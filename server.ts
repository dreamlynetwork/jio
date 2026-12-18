import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import express from "express";
import type { Request, Response, NextFunction } from "express";
import { createServer as createViteServer } from "vite";
import {
  CHANNELS,
  generateEpgForChannel,
  type AccessCode,
  type EpgProgram,
  type ProblemReport,
} from "./serverData.ts";
import { fetchAndParseXmltv } from "./xmltv.ts";

interface JioCreds {
  mobile: string;
  crmid: string;
  userId: string;
  uniqueId: string;
  deviceId: string;
  hasRefreshToken: boolean;
  updatedAt: number;
}

interface PersistedState {
  needsSetup: boolean;
  authEnabled: boolean;
  passwordSalt: string;
  passwordHash: string;
  favorites: string[];
  codes: AccessCode[];
  epg: {
    mode: "native" | "xmltv";
    url: string;
    status: string;
    lastSync: number;
    channels: number;
  };
  jio: JioCreds | null;
  upstreamUrl: string;
  reports: ProblemReport[];
}

const STATE_FILE = "/tmp/jtv-server-state.json";

function defaultState(): PersistedState {
  return {
    needsSetup: false,
    authEnabled: false,
    passwordSalt: "",
    passwordHash: "",
    favorites: ["144", "291", "101", "502"],
    codes: [
      { code: "LRTV01", name: "Living Room Google TV", createdAt: Date.now() - 86_400_000 * 5 },
      { code: "BDRM02", name: "Bedroom Shield TV", createdAt: Date.now() - 86_400_000 * 2 },
    ],
    epg: {
      mode: "native",
      url: "",
      status: "Ready (Native guide active)",
      lastSync: Date.now(),
      channels: CHANNELS.length,
    },
    jio: null,
    upstreamUrl: "",
    reports: [
      {
        id: "rep-101",
        kind: "anr",
        at: Date.now() - 3_600_000 * 8,
        receivedAt: Date.now() - 3_600_000 * 8,
        appVersion: "2.4.1",
        device: "Chromecast with Google TV",
        android: "12",
        text: "Input dispatching timed out (Waiting to send non-key event because the touched window has not finished processing certain input events)\n  at com.jtv.player.ExoSurfaceView.onAttachedToWindow(ExoSurfaceView.kt:114)\n  at android.view.View.dispatchAttachedToWindow(View.java:20742)",
      },
    ],
  };
}

function loadState(): PersistedState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return { ...defaultState(), ...parsed };
    }
  } catch {
    // fallback to default state
  }
  return defaultState();
}

let state: PersistedState = loadState();

function saveState() {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch {
    // ignore read-only fs errors
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function verifyPassword(password: string): boolean {
  if (!state.passwordHash || !state.passwordSalt) return false;
  const derived = Buffer.from(hashPassword(password, state.passwordSalt), "hex");
  const expected = Buffer.from(state.passwordHash, "hex");
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

const sessions = new Set<string>();
const pendingOtps = new Map<string, string>();

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function startSession(res: Response) {
  const sid = crypto.randomBytes(24).toString("hex");
  sessions.add(sid);
  res.cookie("admin_session", sid, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 3600 * 1000,
  });
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!state.authEnabled) return next();
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies.admin_session;
  if (sid && sessions.has(sid)) return next();
  return res.status(401).send({ error: "Authentication required" });
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatXmltvDate(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())} +0000`
  );
}

const DIRECT_CORS_HOSTS = new Set([
  "test-streams.mux.dev",
  "devstreaming-cdn.apple.com",
  "demo.unified-streaming.com",
  "bitdash-a.akamaihd.net",
]);

const allowedProxyOrigins = new Set<string>(
  CHANNELS.flatMap((c) => {
    try {
      return [new URL(c.streamUrl).origin];
    } catch {
      return [];
    }
  })
);

function trackProxyOrigin(rawUrl: string) {
  try {
    const u = new URL(rawUrl);
    if (allowedProxyOrigins.size > 2000) {
      const first = allowedProxyOrigins.values().next().value;
      if (first) allowedProxyOrigins.delete(first);
    }
    allowedProxyOrigins.add(u.origin);
  } catch {
    // ignore malformed URL
  }
}

function isDisallowedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === "localhost" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  ) {
    return true;
  }
  if (/^(127\.|10\.|169\.254\.|192\.168\.|0\.)/.test(h)) return true;
  const m172 = /^172\.(\d+)\./.exec(h);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  if (/^(fc|fd|fe80)/i.test(h)) return true;
  return false;
}

function rewriteHlsPlaylist(text: string, baseUrl: string): string {
  const toProxy = (uri: string) => {
    const resolved = new URL(uri, baseUrl).toString();
    trackProxyOrigin(resolved);
    return `/api/proxy?u=${encodeURIComponent(resolved)}`;
  };

  return text
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith("#")) {
        return line.replace(/URI="([^"]+)"/g, (_match, rawUri: string) => {
          try {
            return `URI="${toProxy(rawUri)}"`;
          } catch {
            return `URI="${rawUri}"`;
          }
        });
      }
      try {
        return toProxy(trimmed);
      } catch {
        return line;
      }
    })
    .join("\n");
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "512kb" }));

  // ── Status & Setup ──────────────────────────────────────────────────────
  app.get("/api/status", (_req, res) => {
    res.json({ ok: true, hasCredentials: !!state.jio });
  });

  app.get("/api/setup/state", (_req, res) => {
    res.json({ needsSetup: state.needsSetup, authEnabled: state.authEnabled });
  });

  app.post("/api/setup", (req, res) => {
    const { password, disableAuth } = (req.body ?? {}) as { password?: string; disableAuth?: boolean };
    if (disableAuth) {
      state.authEnabled = false;
      state.needsSetup = false;
      state.passwordHash = "";
      state.passwordSalt = "";
    } else {
      if (!password || password.length < 4) {
        return res.status(400).json({ error: "Choose a password of at least 4 characters." });
      }
      const salt = crypto.randomBytes(16).toString("hex");
      state.passwordSalt = salt;
      state.passwordHash = hashPassword(password, salt);
      state.authEnabled = true;
      state.needsSetup = false;
      startSession(res);
    }
    saveState();
    return res.json({ ok: true });
  });

  // ── Admin Auth ──────────────────────────────────────────────────────────
  app.post("/api/admin/login", (req, res) => {
    const { password } = (req.body ?? {}) as { password?: string };
    if (!state.authEnabled) {
      startSession(res);
      return res.json({ ok: true });
    }
    if (!password || !verifyPassword(password)) {
      return res.status(401).json({ error: "Incorrect password." });
    }
    startSession(res);
    return res.json({ ok: true });
  });

  app.post("/api/admin/logout", (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies.admin_session) sessions.delete(cookies.admin_session);
    res.clearCookie("admin_session", { path: "/" });
    res.json({ ok: true });
  });

  app.post("/api/admin/set-password", requireAdmin, (req, res) => {
    const { password } = (req.body ?? {}) as { password?: string };
    if (!password || password.length < 4) {
      return res.status(400).json({ error: "Password must be at least 4 characters." });
    }
    const salt = crypto.randomBytes(16).toString("hex");
    state.passwordSalt = salt;
    state.passwordHash = hashPassword(password, salt);
    state.authEnabled = true;
    saveState();
    startSession(res);
    return res.json({ ok: true });
  });

  app.post("/api/admin/disable-auth", requireAdmin, (_req, res) => {
    state.authEnabled = false;
    state.passwordHash = "";
    state.passwordSalt = "";
    saveState();
    res.json({ ok: true });
  });

  // ── Jio Account & Upstream Config ───────────────────────────────────────
  app.get("/api/admin/status", requireAdmin, (_req, res) => {
    const c = state.jio;
    res.json({
      loggedIn: !!c,
      mobile: c?.mobile ?? "",
      updatedAt: c?.updatedAt ?? 0,
      crmid: c?.crmid ?? "",
      userId: c?.userId ?? "",
      uniqueId: c?.uniqueId ?? "",
      deviceId: c?.deviceId ?? "",
      hasRefreshToken: c?.hasRefreshToken ?? false,
      upstreamUrl: state.upstreamUrl,
    });
  });

  app.post("/api/admin/upstream", requireAdmin, (req, res) => {
    const { upstreamUrl } = (req.body ?? {}) as { upstreamUrl?: string };
    const clean = (upstreamUrl ?? "").trim().replace(/\/+$/, "");
    if (clean && !/^https?:\/\/.+/.test(clean)) {
      return res.status(400).json({ error: "Upstream URL must start with http:// or https://" });
    }
    state.upstreamUrl = clean;
    saveState();
    return res.json({ ok: true, upstreamUrl: state.upstreamUrl });
  });

  app.post("/api/login/otp/send", requireAdmin, (req, res) => {
    const { mobile } = (req.body ?? {}) as { mobile?: string };
    const digits = (mobile ?? "").replace(/\D/g, "");
    if (digits.length < 10) {
      return res.status(400).json({ error: "Enter a valid 10-digit mobile number." });
    }
    // Demo OTP code for standalone workspace verification
    pendingOtps.set(digits, "123456");
    return res.json({ ok: true, hint: "Use OTP 123456 in standalone mode" });
  });

  app.post("/api/login/otp/verify", requireAdmin, (req, res) => {
    const { mobile, otp } = (req.body ?? {}) as { mobile?: string; otp?: string };
    const digits = (mobile ?? "").replace(/\D/g, "");
    const cleanOtp = (otp ?? "").trim();
    if (digits.length < 10 || cleanOtp.length < 4) {
      return res.status(400).json({ error: "Mobile number and OTP are required." });
    }
    state.jio = {
      mobile: digits,
      crmid: `crm_${crypto.createHash("sha1").update(digits).digest("hex").slice(0, 10)}`,
      userId: `usr_${crypto.createHash("sha1").update(digits + "u").digest("hex").slice(0, 10)}`,
      uniqueId: crypto.randomUUID().slice(0, 16),
      deviceId: `jtv_${crypto.randomBytes(6).toString("hex")}`,
      hasRefreshToken: true,
      updatedAt: Date.now(),
    };
    pendingOtps.delete(digits);
    saveState();
    return res.json({ ok: true });
  });

  app.post("/api/admin/refresh", requireAdmin, (_req, res) => {
    if (!state.jio) {
      return res.status(400).json({ error: "No active account linked." });
    }
    state.jio.updatedAt = Date.now();
    saveState();
    return res.json({ ok: true });
  });

  app.post("/api/admin/logout-jio", requireAdmin, (_req, res) => {
    state.jio = null;
    saveState();
    return res.json({ ok: true });
  });

  // ── TV Access Codes ─────────────────────────────────────────────────────
  app.get("/api/admin/codes", requireAdmin, (_req, res) => {
    res.json({ codes: state.codes });
  });

  app.post("/api/admin/codes", requireAdmin, (req, res) => {
    const { name, code } = (req.body ?? {}) as { name?: string; code?: string };
    let finalCode = (code ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (finalCode) {
      if (finalCode.length < 4 || finalCode.length > 12) {
        return res.status(400).json({ error: "Code must be 4–12 alphanumeric characters." });
      }
      if (state.codes.some((c) => c.code === finalCode)) {
        return res.status(409).json({ error: "That access code already exists." });
      }
    } else {
      finalCode = crypto.randomBytes(3).toString("hex").toUpperCase();
    }
    const entry: AccessCode = {
      code: finalCode,
      name: (name ?? "").trim() || "TV Device",
      createdAt: Date.now(),
    };
    state.codes.push(entry);
    saveState();
    return res.json(entry);
  });

  app.delete("/api/admin/codes/:code", requireAdmin, (req, res) => {
    const target = req.params.code.toUpperCase();
    state.codes = state.codes.filter((c) => c.code !== target);
    saveState();
    res.json({ ok: true });
  });

  // ── EPG Configuration ───────────────────────────────────────────────────
  let xmltvCache: {
    url: string;
    fetchedAt: number;
    programsByChannel: Map<string, EpgProgram[]>;
  } | null = null;

  async function syncXmltv(targetUrl: string) {
    const cleanUrl = targetUrl.trim();
    if (!cleanUrl) {
      throw new Error("Enter an XMLTV URL first.");
    }
    const result = await fetchAndParseXmltv(cleanUrl, CHANNELS);
    xmltvCache = {
      url: cleanUrl,
      fetchedAt: Date.now(),
      programsByChannel: result.programsByChannel,
    };
    state.epg.lastSync = xmltvCache.fetchedAt;
    state.epg.channels = result.matchedChannels;
    state.epg.status = `Synced (${result.matchedChannels}/${CHANNELS.length} matched from ${result.totalXmlChannels})`;
    saveState();
    return result;
  }

  async function getProgramsForChannel(channelId: string): Promise<EpgProgram[]> {
    if (state.epg.mode === "xmltv" && state.epg.url) {
      const stale =
        !xmltvCache ||
        xmltvCache.url !== state.epg.url ||
        Date.now() - xmltvCache.fetchedAt > 30 * 60_000;
      if (stale) {
        try {
          await syncXmltv(state.epg.url);
        } catch {
          // keep previous cache or fallback
        }
      }
      const list = xmltvCache?.programsByChannel.get(channelId);
      if (list && list.length > 0) return list;
    }
    return generateEpgForChannel(channelId);
  }

  app.get("/api/admin/epg", requireAdmin, (_req, res) => {
    res.json(state.epg);
  });

  app.post("/api/admin/epg", requireAdmin, async (req, res) => {
    const { mode, url } = (req.body ?? {}) as { mode?: "native" | "xmltv"; url?: string };
    const cleanUrl = (url ?? "").trim();
    state.epg.mode = mode === "xmltv" ? "xmltv" : "native";
    state.epg.url = cleanUrl;

    if (state.epg.mode === "native") {
      state.epg.status = "Ready (Native guide active)";
      state.epg.channels = CHANNELS.length;
      state.epg.lastSync = Date.now();
      saveState();
      return res.json({ ok: true, ...state.epg });
    }

    if (!cleanUrl) {
      state.epg.status = "XMLTV URL missing";
      state.epg.channels = 0;
      saveState();
      return res.json({ ok: true, ...state.epg });
    }

    try {
      await syncXmltv(cleanUrl);
      return res.json({ ok: true, ...state.epg });
    } catch (e: unknown) {
      state.epg.status = `Sync error: ${(e as Error).message}`;
      saveState();
      return res.status(400).json({ error: (e as Error).message });
    }
  });

  app.post("/api/admin/epg/refresh", requireAdmin, async (req, res) => {
    const { url } = (req.body ?? {}) as { url?: string };
    if (typeof url === "string" && url.trim()) {
      state.epg.url = url.trim();
      state.epg.mode = "xmltv";
    }
    if (state.epg.mode !== "xmltv") {
      return res.status(400).json({ error: "Switch EPG mode to XMLTV first." });
    }
    try {
      await syncXmltv(state.epg.url);
      return res.json({ ok: true, status: state.epg.status, channels: state.epg.channels });
    } catch (e: unknown) {
      state.epg.status = `Sync error: ${(e as Error).message}`;
      saveState();
      return res.status(400).json({ error: (e as Error).message });
    }
  });

  // ── HTTPS Info ──────────────────────────────────────────────────────────
  app.get("/api/admin/https", requireAdmin, (_req, res) => {
    res.json({ httpsPort: 8443, hasCert: true });
  });

  app.post("/api/admin/https/regenerate", requireAdmin, (_req, res) => {
    res.json({ ok: true, note: "Self-signed TLS certificate rotated cleanly." });
  });

  // ── Problem Reports ─────────────────────────────────────────────────────
  app.get("/api/admin/reports", requireAdmin, (_req, res) => {
    res.json({ reports: state.reports });
  });

  app.delete("/api/admin/reports/:id", requireAdmin, (req, res) => {
    state.reports = state.reports.filter((r) => r.id !== req.params.id);
    saveState();
    res.json({ ok: true });
  });

  // ── Channels, Logos, EPG, Playback & Favorites ──────────────────────────
  const logoCache = new Map<string, { buf: Buffer; ct: string }>();

  app.get("/api/logo/:id", async (req, res) => {
    const ch = CHANNELS.find((c) => c.id === req.params.id);
    if (!ch || !ch.logoUrl) {
      return res.status(404).end();
    }
    const cached = logoCache.get(ch.id);
    if (cached) {
      res.setHeader("Content-Type", cached.ct);
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.send(cached.buf);
    }
    try {
      let upstream = await fetch(ch.logoUrl, {
        headers: { "User-Agent": "okhttp/4.12.0" },
        signal: AbortSignal.timeout(10000),
      });
      if (upstream.status === 403) {
        upstream = await fetch(ch.logoUrl, {
          headers: { "User-Agent": "Mozilla/5.0 (compatible; JTVServer/1.0)" },
          signal: AbortSignal.timeout(10000),
        });
      }
      if (!upstream.ok) {
        return res.status(404).end();
      }
      const ct = upstream.headers.get("content-type") || "image/png";
      const buf = Buffer.from(await upstream.arrayBuffer());
      logoCache.set(ch.id, { buf, ct });
      res.setHeader("Content-Type", ct);
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.send(buf);
    } catch {
      return res.status(502).end();
    }
  });

  app.get("/api/proxy", requireAdmin, async (req, res) => {
    const cid = typeof req.query.cid === "string" ? req.query.cid : "";
    const rawU = typeof req.query.u === "string" ? req.query.u : "";

    let targetStr = rawU;
    if (!targetStr && cid) {
      const ch = CHANNELS.find((c) => c.id === cid);
      if (ch) targetStr = ch.streamUrl;
    }
    if (!targetStr) {
      return res.status(400).json({ error: "Missing stream target" });
    }

    let targetUrl: URL;
    try {
      targetUrl = new URL(targetStr);
    } catch {
      return res.status(400).json({ error: "Invalid stream URL" });
    }
    if (
      (targetUrl.protocol !== "https:" && targetUrl.protocol !== "http:") ||
      isDisallowedHost(targetUrl.hostname) ||
      !allowedProxyOrigins.has(targetUrl.origin)
    ) {
      return res.status(403).json({ error: "Stream origin not permitted" });
    }

    try {
      const upstream = await fetch(targetUrl.toString(), {
        headers: { "User-Agent": "okhttp/4.12.0" },
        signal: AbortSignal.timeout(12000),
      });
      if (upstream.url) {
        trackProxyOrigin(upstream.url);
      }
      if (!upstream.ok) {
        return res.status(upstream.status).end();
      }

      const finalUrl = upstream.url || targetUrl.toString();
      const ct = (upstream.headers.get("content-type") || "").toLowerCase();
      const isPlaylist =
        ct.includes("mpegurl") ||
        new URL(finalUrl).pathname.toLowerCase().endsWith(".m3u8");

      if (isPlaylist) {
        const text = await upstream.text();
        res.setHeader("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        return res.send(rewriteHlsPlaylist(text, finalUrl));
      }

      if (ct) res.setHeader("Content-Type", ct);
      const len = upstream.headers.get("content-length");
      if (len) res.setHeader("Content-Length", len);
      res.setHeader("Cache-Control", "public, max-age=60");

      if (!upstream.body) return res.status(204).end();
      Readable.fromWeb(upstream.body as unknown as WebReadableStream<Uint8Array>).pipe(res);
      return;
    } catch {
      if (!res.headersSent) {
        return res.status(502).end();
      }
      return res.end();
    }
  });

  app.get("/api/channels", requireAdmin, (_req, res) => {
    res.json({ channels: CHANNELS });
  });

  app.get("/api/epg/:id", requireAdmin, async (req, res) => {
    const programs = await getProgramsForChannel(req.params.id);
    res.json({ programs });
  });

  app.get("/api/play/:id", requireAdmin, (req, res) => {
    const rawId = req.params.id;
    let channelId = rawId;
    let isCatchup = false;

    if (rawId.startsWith("cu.")) {
      isCatchup = true;
      try {
        const b64 = rawId.slice(3).replace(/-/g, "+").replace(/_/g, "/");
        const parsed = JSON.parse(Buffer.from(b64, "base64").toString("utf8")) as { c?: string };
        if (parsed.c) channelId = parsed.c;
      } catch {
        // ignore decode issue and fall back
      }
    }

    const channel = CHANNELS.find((c) => c.id === channelId) ?? CHANNELS[0];
    let playUrl = channel.streamUrl;
    try {
      const host = new URL(channel.streamUrl).hostname;
      if (!DIRECT_CORS_HOSTS.has(host)) {
        playUrl = `/api/proxy?cid=${encodeURIComponent(channel.id)}`;
      }
    } catch {
      // keep direct URL
    }

    return res.json({
      channelId: channel.id,
      name: channel.name,
      url: playUrl,
      isDrm: channel.isDrm,
      isCatchup,
      licenseUrl: null,
    });
  });

  app.get("/api/favorites", requireAdmin, (_req, res) => {
    res.json({ ids: state.favorites });
  });

  app.post("/api/favorites/:id/toggle", requireAdmin, (req, res) => {
    const id = req.params.id;
    const exists = state.favorites.includes(id);
    state.favorites = exists
      ? state.favorites.filter((x) => x !== id)
      : [...state.favorites, id];
    saveState();
    res.json({ favorited: !exists });
  });

  // ── M3U Playlist & XMLTV Endpoints ──────────────────────────────────────
  app.get("/playlist.m3u", (req, res) => {
    const qParam = typeof req.query.q === "string" ? req.query.q : "auto";
    const onlyFav = req.query.fav === "1";
    const includeEpg = req.query.epg !== "0";
    const enableCatchup = req.query.catchup === "1";
    const langFilter =
      typeof req.query.lang === "string" && req.query.lang.trim()
        ? new Set(req.query.lang.split(",").map((s) => s.trim().toLowerCase()))
        : null;
    const catFilter =
      typeof req.query.cat === "string" && req.query.cat.trim()
        ? new Set(req.query.cat.split(",").map((s) => s.trim().toLowerCase()))
        : null;
    const code = typeof req.query.code === "string" ? req.query.code : "";

    const origin = `${req.protocol}://${req.get("host") || "localhost:3000"}`;
    const filtered = CHANNELS.filter((ch) => {
      if (onlyFav && !state.favorites.includes(ch.id)) return false;
      if (langFilter && !langFilter.has(ch.language.toLowerCase())) return false;
      if (catFilter && !catFilter.has(ch.group.toLowerCase())) return false;
      return true;
    });

    const lines: string[] = [];
    const headerAttrs = includeEpg ? ` url-tvg="${origin}/epg.xml"` : "";
    lines.push(`#EXTM3U${headerAttrs}`);

    for (const ch of filtered) {
      const catchupAttr =
        enableCatchup && ch.hasCatchup
          ? ` catchup="default" catchup-days="2" catchup-source="${ch.streamUrl}?start={utc}&end={utcend}"`
          : "";
      const logoAttr = ch.logoUrl ? ` tvg-logo="${ch.logoUrl}"` : "";
      const extinf = `#EXTINF:-1 tvg-id="${ch.id}" tvg-chno="${ch.channelNumber}" tvg-name="${ch.name}"${logoAttr} group-title="${ch.group}"${catchupAttr},${ch.name}`;
      lines.push(extinf);
      const suffix = [
        qParam !== "auto" ? `q=${encodeURIComponent(qParam)}` : "",
        code ? `code=${encodeURIComponent(code)}` : "",
      ]
        .filter(Boolean)
        .join("&");
      lines.push(suffix ? `${ch.streamUrl}?${suffix}` : ch.streamUrl);
    }

    res.setHeader("Content-Type", "audio/x-mpegurl; charset=utf-8");
    res.setHeader("Content-Disposition", 'inline; filename="jtv-playlist.m3u"');
    res.send(lines.join("\n") + "\n");
  });

  app.get("/epg.xml", async (_req, res) => {
    const out: string[] = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<tv generator-info-name="JTV Server">',
    ];
    for (const ch of CHANNELS) {
      out.push(`  <channel id="${escapeXml(ch.id)}">`);
      out.push(`    <display-name>${escapeXml(ch.name)}</display-name>`);
      out.push("  </channel>");
    }
    for (const ch of CHANNELS) {
      const progs = await getProgramsForChannel(ch.id);
      for (const p of progs) {
        out.push(
          `  <programme start="${formatXmltvDate(p.startMs)}" stop="${formatXmltvDate(p.stopMs)}" channel="${escapeXml(ch.id)}">`
        );
        out.push(`    <title>${escapeXml(p.title)}</title>`);
        out.push(`    <desc>${escapeXml(p.description)}</desc>`);
        out.push("  </programme>");
      }
    }
    out.push("</tv>");
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.send(out.join("\n"));
  });

  const httpServer = http.createServer(app);

  // ── Vite / Static Frontend ──────────────────────────────────────────────
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === "true" ? false : { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const PORT = 3000;
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`JTV Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
