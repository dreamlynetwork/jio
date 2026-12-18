import {
  CHANNELS,
  generateEpgForChannel,
  type AccessCode,
  type EpgProgram,
  type ProblemReport,
} from "../../serverData.ts";
import { fetchAndParseXmltv } from "../../xmltv.ts";

export interface PagesEnv {
  PROXY_SECRET?: string;
  JTV_KV?: {
    get(key: string): Promise<string | null>;
    put(key: string, value: string): Promise<void>;
  };
}

export interface PagesContext {
  request: Request;
  env: PagesEnv;
  params: Record<string, string | string[]>;
}

interface JioCreds {
  mobile: string;
  crmid: string;
  userId: string;
  uniqueId: string;
  deviceId: string;
  hasRefreshToken: boolean;
  updatedAt: number;
}

interface EdgeState {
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

const DIRECT_CORS_HOSTS = new Set([
  "test-streams.mux.dev",
  "devstreaming-cdn.apple.com",
  "demo.unified-streaming.com",
  "bitdash-a.akamaihd.net",
]);

const DEFAULT_FALLBACK_SECRET = "jtv-edge-proxy-v1";

function defaultState(): EdgeState {
  const now = Date.now();
  return {
    needsSetup: false,
    authEnabled: false,
    passwordSalt: "",
    passwordHash: "",
    favorites: ["144", "291", "101", "502"],
    codes: [
      { code: "LRTV01", name: "Living Room Google TV", createdAt: now - 86_400_000 * 5 },
      { code: "BDRM02", name: "Bedroom Shield TV", createdAt: now - 86_400_000 * 2 },
    ],
    epg: {
      mode: "native",
      url: "",
      status: "Ready (Native guide active)",
      lastSync: now,
      channels: CHANNELS.length,
    },
    jio: null,
    upstreamUrl: "",
    reports: [
      {
        id: "rep-101",
        kind: "anr",
        at: now - 3_600_000 * 8,
        receivedAt: now - 3_600_000 * 8,
        appVersion: "2.4.1",
        device: "Chromecast with Google TV",
        android: "12",
        text: "Input dispatching timed out (Waiting to send non-key event because the touched window has not finished processing certain input events)\n  at com.jtv.player.ExoSurfaceView.onAttachedToWindow(ExoSurfaceView.kt:114)\n  at android.view.View.dispatchAttachedToWindow(View.java:20742)",
      },
    ],
  };
}

function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function randomHex(lenBytes: number): string {
  const bytes = new Uint8Array(lenBytes);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return toHex(digest);
}

async function hmacSign(secret: string, value: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(value));
  return toHex(sig).slice(0, 32);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function loadState(req: Request, env: PagesEnv): Promise<EdgeState> {
  const base = defaultState();
  if (env.JTV_KV) {
    try {
      const raw = await env.JTV_KV.get("jtv_state");
      if (raw) {
        return { ...base, ...(JSON.parse(raw) as Partial<EdgeState>) };
      }
    } catch {
      // fall through to cookie
    }
  }
  const cookies = parseCookies(req.headers.get("cookie"));
  if (cookies.jtv_favs) {
    try {
      const parsed = JSON.parse(cookies.jtv_favs);
      if (Array.isArray(parsed)) {
        base.favorites = parsed.filter((x): x is string => typeof x === "string");
      }
    } catch {
      // ignore invalid cookie
    }
  }
  if (cookies.jtv_cfg) {
    try {
      const cfg = JSON.parse(cookies.jtv_cfg) as Partial<EdgeState>;
      return { ...base, ...cfg, favorites: base.favorites };
    } catch {
      // ignore invalid cookie
    }
  }
  return base;
}

async function saveState(
  state: EdgeState,
  env: PagesEnv,
  headers: Headers,
  isHttps: boolean
): Promise<void> {
  if (env.JTV_KV) {
    try {
      await env.JTV_KV.put("jtv_state", JSON.stringify(state));
    } catch {
      // ignore KV write issue
    }
  }
  const secure = isHttps ? "; Secure" : "";
  headers.append(
    "Set-Cookie",
    `jtv_favs=${encodeURIComponent(JSON.stringify(state.favorites))}; Path=/; Max-Age=2592000; SameSite=Lax${secure}`
  );
  const cfgCookie = JSON.stringify({
    needsSetup: state.needsSetup,
    authEnabled: state.authEnabled,
    passwordSalt: state.passwordSalt,
    passwordHash: state.passwordHash,
    codes: state.codes.slice(0, 20),
    epg: state.epg,
    jio: state.jio,
    upstreamUrl: state.upstreamUrl,
  });
  headers.append(
    "Set-Cookie",
    `jtv_cfg=${encodeURIComponent(cfgCookie)}; Path=/; Max-Age=2592000; SameSite=Lax${secure}`
  );
}

async function startAdminSession(
  headers: Headers,
  secret: string,
  isHttps: boolean
): Promise<void> {
  const token = randomHex(12);
  const sig = await hmacSign(secret, `sess:${token}`);
  const secure = isHttps ? "; Secure" : "";
  headers.append(
    "Set-Cookie",
    `admin_session=${encodeURIComponent(`${token}.${sig}`)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${secure}`
  );
}

async function isAuthorized(
  req: Request,
  state: EdgeState,
  secret: string
): Promise<boolean> {
  if (!state.authEnabled) return true;
  const cookies = parseCookies(req.headers.get("cookie"));
  const raw = cookies.admin_session;
  if (!raw) return false;
  const dot = raw.indexOf(".");
  if (dot <= 0) return false;
  const token = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const expected = await hmacSign(secret, `sess:${token}`);
  return timingSafeEqualStr(sig, expected);
}

function json(data: unknown, status = 200, headers?: Headers): Response {
  const out = new Headers(headers);
  out.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(data), { status, headers: out });
}

async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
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

const KNOWN_STREAM_ORIGINS = new Set<string>(
  CHANNELS.flatMap((c) => {
    try {
      return [new URL(c.streamUrl).origin];
    } catch {
      return [];
    }
  })
);

async function rewriteHlsPlaylist(
  text: string,
  baseUrl: string,
  secret: string
): Promise<string> {
  const toProxy = async (uri: string) => {
    const resolved = new URL(uri, baseUrl).toString();
    const sig = await hmacSign(secret, `proxy:${resolved}`);
    return `/api/proxy?u=${encodeURIComponent(resolved)}&sig=${encodeURIComponent(sig)}`;
  };

  const lines = text.split(/\r?\n/);
  const out: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      out.push(line);
      continue;
    }
    if (trimmed.startsWith("#")) {
      const matches = [...line.matchAll(/URI="([^"]+)"/g)];
      if (matches.length === 0) {
        out.push(line);
        continue;
      }
      let updated = line;
      for (const m of matches) {
        const rawUri = m[1];
        try {
          const proxied = await toProxy(rawUri);
          updated = updated.replace(`URI="${rawUri}"`, `URI="${proxied}"`);
        } catch {
          // leave unchanged if invalid URI
        }
      }
      out.push(updated);
      continue;
    }
    try {
      out.push(await toProxy(trimmed));
    } catch {
      out.push(line);
    }
  }

  return out.join("\n");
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

let workerXmltvCache: {
  url: string;
  fetchedAt: number;
  programsByChannel: Map<string, EpgProgram[]>;
} | null = null;

async function syncWorkerXmltv(state: EdgeState) {
  const cleanUrl = state.epg.url.trim();
  if (!cleanUrl) {
    throw new Error("Enter an XMLTV URL first.");
  }
  const result = await fetchAndParseXmltv(cleanUrl, CHANNELS);
  workerXmltvCache = {
    url: cleanUrl,
    fetchedAt: Date.now(),
    programsByChannel: result.programsByChannel,
  };
  state.epg.lastSync = workerXmltvCache.fetchedAt;
  state.epg.channels = result.matchedChannels;
  state.epg.status = `Synced (${result.matchedChannels}/${CHANNELS.length} matched from ${result.totalXmlChannels})`;
  return result;
}

async function getWorkerProgramsForChannel(
  state: EdgeState,
  channelId: string
): Promise<EpgProgram[]> {
  if (state.epg.mode === "xmltv" && state.epg.url) {
    const stale =
      !workerXmltvCache ||
      workerXmltvCache.url !== state.epg.url ||
      Date.now() - workerXmltvCache.fetchedAt > 30 * 60_000;
    if (stale) {
      try {
        await syncWorkerXmltv(state);
      } catch {
        // fallback cleanly
      }
    }
    const list = workerXmltvCache?.programsByChannel.get(channelId);
    if (list && list.length > 0) return list;
  }
  return generateEpgForChannel(channelId);
}

export async function handleApiRequest(context: PagesContext): Promise<Response> {
  const { request: req, env } = context;
  const url = new URL(req.url);
  const pathname = url.pathname;
  const method = req.method.toUpperCase();
  const isHttps = url.protocol === "https:";
  const secret = env.PROXY_SECRET || DEFAULT_FALLBACK_SECRET;

  const state = await loadState(req, env);
  const headers = new Headers();

  // ── Public Status & Setup ──────────────────────────────────────────────
  if (pathname === "/api/status" && method === "GET") {
    return json({ ok: true, hasCredentials: !!state.jio });
  }

  if (pathname === "/api/setup/state" && method === "GET") {
    return json({ needsSetup: state.needsSetup, authEnabled: state.authEnabled });
  }

  if (pathname === "/api/setup" && method === "POST") {
    const body = await readJson<{ password?: string; disableAuth?: boolean }>(req);
    if (body.disableAuth) {
      state.authEnabled = false;
      state.needsSetup = false;
      state.passwordHash = "";
      state.passwordSalt = "";
    } else {
      if (!body.password || body.password.length < 4) {
        return json({ error: "Choose a password of at least 4 characters." }, 400);
      }
      const salt = randomHex(16);
      state.passwordSalt = salt;
      state.passwordHash = await sha256Hex(`${salt}:${body.password}`);
      state.authEnabled = true;
      state.needsSetup = false;
      await startAdminSession(headers, secret, isHttps);
    }
    await saveState(state, env, headers, isHttps);
    return json({ ok: true }, 200, headers);
  }

  // ── Admin Login / Logout ───────────────────────────────────────────────
  if (pathname === "/api/admin/login" && method === "POST") {
    const body = await readJson<{ password?: string }>(req);
    if (!state.authEnabled) {
      await startAdminSession(headers, secret, isHttps);
      return json({ ok: true }, 200, headers);
    }
    const candidate = body.password
      ? await sha256Hex(`${state.passwordSalt}:${body.password}`)
      : "";
    if (!state.passwordHash || !timingSafeEqualStr(candidate, state.passwordHash)) {
      return json({ error: "Incorrect password." }, 401);
    }
    await startAdminSession(headers, secret, isHttps);
    return json({ ok: true }, 200, headers);
  }

  if (pathname === "/api/admin/logout" && method === "POST") {
    const secure = isHttps ? "; Secure" : "";
    headers.append(
      "Set-Cookie",
      `admin_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`
    );
    return json({ ok: true }, 200, headers);
  }

  // ── Logo Asset Proxy (Public, Edge-Cached) ─────────────────────────────
  if (pathname.startsWith("/api/logo/") && method === "GET") {
    const id = decodeURIComponent(pathname.slice("/api/logo/".length));
    const ch = CHANNELS.find((c) => c.id === id);
    if (!ch || !ch.logoUrl) {
      return new Response(null, { status: 404 });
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
        return new Response(null, { status: 404 });
      }
      const out = new Headers();
      out.set("Content-Type", upstream.headers.get("content-type") || "image/png");
      out.set("Cache-Control", "public, max-age=86400");
      return new Response(upstream.body, { status: 200, headers: out });
    } catch {
      return new Response(null, { status: 502 });
    }
  }

  // ── Protected Routes ───────────────────────────────────────────────────
  if (!(await isAuthorized(req, state, secret))) {
    return json({ error: "Authentication required" }, 401);
  }

  if (pathname === "/api/admin/set-password" && method === "POST") {
    const body = await readJson<{ password?: string }>(req);
    if (!body.password || body.password.length < 4) {
      return json({ error: "Password must be at least 4 characters." }, 400);
    }
    const salt = randomHex(16);
    state.passwordSalt = salt;
    state.passwordHash = await sha256Hex(`${salt}:${body.password}`);
    state.authEnabled = true;
    await saveState(state, env, headers, isHttps);
    await startAdminSession(headers, secret, isHttps);
    return json({ ok: true }, 200, headers);
  }

  if (pathname === "/api/admin/disable-auth" && method === "POST") {
    state.authEnabled = false;
    state.passwordHash = "";
    state.passwordSalt = "";
    await saveState(state, env, headers, isHttps);
    return json({ ok: true }, 200, headers);
  }

  if (pathname === "/api/admin/status" && method === "GET") {
    const c = state.jio;
    return json({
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
  }

  if (pathname === "/api/admin/upstream" && method === "POST") {
    const body = await readJson<{ upstreamUrl?: string }>(req);
    const clean = (body.upstreamUrl ?? "").trim().replace(/\/+$/, "");
    if (clean && !/^https?:\/\/.+/.test(clean)) {
      return json({ error: "Upstream URL must start with http:// or https://" }, 400);
    }
    state.upstreamUrl = clean;
    await saveState(state, env, headers, isHttps);
    return json({ ok: true, upstreamUrl: state.upstreamUrl }, 200, headers);
  }

  if (pathname === "/api/login/otp/send" && method === "POST") {
    const body = await readJson<{ mobile?: string }>(req);
    const digits = (body.mobile ?? "").replace(/\D/g, "");
    if (digits.length < 10) {
      return json({ error: "Enter a valid 10-digit mobile number." }, 400);
    }
    return json({ ok: true, hint: "Use OTP 123456 in standalone mode" });
  }

  if (pathname === "/api/login/otp/verify" && method === "POST") {
    const body = await readJson<{ mobile?: string; otp?: string }>(req);
    const digits = (body.mobile ?? "").replace(/\D/g, "");
    const cleanOtp = (body.otp ?? "").trim();
    if (digits.length < 10 || cleanOtp.length < 4) {
      return json({ error: "Mobile number and OTP are required." }, 400);
    }
    state.jio = {
      mobile: digits,
      crmid: `crm_${(await sha256Hex(digits)).slice(0, 10)}`,
      userId: `usr_${(await sha256Hex(`${digits}u`)).slice(0, 10)}`,
      uniqueId: crypto.randomUUID().slice(0, 16),
      deviceId: `jtv_${randomHex(6)}`,
      hasRefreshToken: true,
      updatedAt: Date.now(),
    };
    await saveState(state, env, headers, isHttps);
    return json({ ok: true }, 200, headers);
  }

  if (pathname === "/api/admin/refresh" && method === "POST") {
    if (!state.jio) {
      return json({ error: "No active account linked." }, 400);
    }
    state.jio.updatedAt = Date.now();
    await saveState(state, env, headers, isHttps);
    return json({ ok: true }, 200, headers);
  }

  if (pathname === "/api/admin/logout-jio" && method === "POST") {
    state.jio = null;
    await saveState(state, env, headers, isHttps);
    return json({ ok: true }, 200, headers);
  }

  if (pathname === "/api/admin/codes" && method === "GET") {
    return json({ codes: state.codes });
  }

  if (pathname === "/api/admin/codes" && method === "POST") {
    const body = await readJson<{ name?: string; code?: string }>(req);
    let finalCode = (body.code ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (finalCode) {
      if (finalCode.length < 4 || finalCode.length > 12) {
        return json({ error: "Code must be 4–12 alphanumeric characters." }, 400);
      }
      if (state.codes.some((c) => c.code === finalCode)) {
        return json({ error: "That access code already exists." }, 409);
      }
    } else {
      finalCode = randomHex(3).toUpperCase();
    }
    const entry: AccessCode = {
      code: finalCode,
      name: (body.name ?? "").trim() || "TV Device",
      createdAt: Date.now(),
    };
    state.codes.push(entry);
    await saveState(state, env, headers, isHttps);
    return json(entry, 200, headers);
  }

  if (pathname.startsWith("/api/admin/codes/") && method === "DELETE") {
    const target = decodeURIComponent(pathname.slice("/api/admin/codes/".length)).toUpperCase();
    state.codes = state.codes.filter((c) => c.code !== target);
    await saveState(state, env, headers, isHttps);
    return json({ ok: true }, 200, headers);
  }

  if (pathname === "/api/admin/epg" && method === "GET") {
    return json(state.epg);
  }

  if (pathname === "/api/admin/epg" && method === "POST") {
    const body = await readJson<{ mode?: "native" | "xmltv"; url?: string }>(req);
    const cleanUrl = (body.url ?? "").trim();
    state.epg.mode = body.mode === "xmltv" ? "xmltv" : "native";
    state.epg.url = cleanUrl;

    if (state.epg.mode === "native") {
      state.epg.status = "Ready (Native guide active)";
      state.epg.channels = CHANNELS.length;
      state.epg.lastSync = Date.now();
      await saveState(state, env, headers, isHttps);
      return json({ ok: true, ...state.epg }, 200, headers);
    }

    if (!cleanUrl) {
      state.epg.status = "XMLTV URL missing";
      state.epg.channels = 0;
      await saveState(state, env, headers, isHttps);
      return json({ ok: true, ...state.epg }, 200, headers);
    }

    try {
      await syncWorkerXmltv(state);
      await saveState(state, env, headers, isHttps);
      return json({ ok: true, ...state.epg }, 200, headers);
    } catch (e: unknown) {
      state.epg.status = `Sync error: ${(e as Error).message}`;
      await saveState(state, env, headers, isHttps);
      return json({ error: (e as Error).message }, 400, headers);
    }
  }

  if (pathname === "/api/admin/epg/refresh" && method === "POST") {
    const body = await readJson<{ url?: string }>(req);
    if (typeof body.url === "string" && body.url.trim()) {
      state.epg.url = body.url.trim();
      state.epg.mode = "xmltv";
    }
    if (state.epg.mode !== "xmltv") {
      return json({ error: "Switch EPG mode to XMLTV first." }, 400);
    }
    try {
      await syncWorkerXmltv(state);
      await saveState(state, env, headers, isHttps);
      return json(
        { ok: true, status: state.epg.status, channels: state.epg.channels },
        200,
        headers
      );
    } catch (e: unknown) {
      state.epg.status = `Sync error: ${(e as Error).message}`;
      await saveState(state, env, headers, isHttps);
      return json({ error: (e as Error).message }, 400, headers);
    }
  }

  if (pathname === "/api/admin/https" && method === "GET") {
    return json({ httpsPort: 443, hasCert: true });
  }

  if (pathname === "/api/admin/https/regenerate" && method === "POST") {
    return json({ ok: true, note: "Edge TLS certificates are managed automatically by Cloudflare." });
  }

  if (pathname === "/api/admin/reports" && method === "GET") {
    return json({ reports: state.reports });
  }

  if (pathname.startsWith("/api/admin/reports/") && method === "DELETE") {
    const id = decodeURIComponent(pathname.slice("/api/admin/reports/".length));
    state.reports = state.reports.filter((r) => r.id !== id);
    await saveState(state, env, headers, isHttps);
    return json({ ok: true }, 200, headers);
  }

  // ── Channels, EPG, Playback, Proxy & Favorites ─────────────────────────
  if (pathname === "/api/channels" && method === "GET") {
    return json({ channels: CHANNELS });
  }

  if (pathname.startsWith("/api/epg/") && method === "GET") {
    const id = decodeURIComponent(pathname.slice("/api/epg/".length));
    const programs = await getWorkerProgramsForChannel(state, id);
    return json({ programs });
  }

  if (pathname.startsWith("/api/play/") && method === "GET") {
    const rawId = decodeURIComponent(pathname.slice("/api/play/".length));
    let channelId = rawId;
    let isCatchup = false;

    if (rawId.startsWith("cu.")) {
      isCatchup = true;
      try {
        const b64 = rawId.slice(3).replace(/-/g, "+").replace(/_/g, "/");
        const parsed = JSON.parse(atob(b64)) as { c?: string };
        if (parsed.c) channelId = parsed.c;
      } catch {
        // ignore decode issue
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

    return json({
      channelId: channel.id,
      name: channel.name,
      url: playUrl,
      isDrm: channel.isDrm,
      isCatchup,
      licenseUrl: null,
    });
  }

  if (pathname === "/api/proxy" && method === "GET") {
    const cid = url.searchParams.get("cid") ?? "";
    const rawU = url.searchParams.get("u") ?? "";
    const sig = url.searchParams.get("sig") ?? "";

    let targetStr = rawU;
    let authorizedTarget = false;

    if (!targetStr && cid) {
      const ch = CHANNELS.find((c) => c.id === cid);
      if (ch) {
        targetStr = ch.streamUrl;
        authorizedTarget = true;
      }
    } else if (targetStr && sig) {
      const expected = await hmacSign(secret, `proxy:${targetStr}`);
      authorizedTarget = timingSafeEqualStr(sig, expected);
    }

    if (!targetStr) {
      return json({ error: "Missing stream target" }, 400);
    }

    let targetUrl: URL;
    try {
      targetUrl = new URL(targetStr);
    } catch {
      return json({ error: "Invalid stream URL" }, 400);
    }

    if (
      (targetUrl.protocol !== "https:" && targetUrl.protocol !== "http:") ||
      isDisallowedHost(targetUrl.hostname) ||
      (!authorizedTarget && !KNOWN_STREAM_ORIGINS.has(targetUrl.origin))
    ) {
      return json({ error: "Stream origin not permitted" }, 403);
    }

    try {
      const upstream = await fetch(targetUrl.toString(), {
        headers: { "User-Agent": "okhttp/4.12.0" },
        signal: AbortSignal.timeout(12000),
      });
      if (!upstream.ok) {
        return new Response(null, { status: upstream.status });
      }

      const finalUrl = upstream.url || targetUrl.toString();
      const ct = (upstream.headers.get("content-type") || "").toLowerCase();
      const isPlaylist =
        ct.includes("mpegurl") ||
        new URL(finalUrl).pathname.toLowerCase().endsWith(".m3u8");

      if (isPlaylist) {
        const text = await upstream.text();
        const rewritten = await rewriteHlsPlaylist(text, finalUrl, secret);
        return new Response(rewritten, {
          status: 200,
          headers: {
            "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      }

      const out = new Headers();
      if (ct) out.set("Content-Type", ct);
      const len = upstream.headers.get("content-length");
      if (len) out.set("Content-Length", len);
      out.set("Cache-Control", "public, max-age=60");
      return new Response(upstream.body, { status: 200, headers: out });
    } catch {
      return new Response(null, { status: 502 });
    }
  }

  if (pathname === "/api/favorites" && method === "GET") {
    return json({ ids: state.favorites });
  }

  if (
    pathname.startsWith("/api/favorites/") &&
    pathname.endsWith("/toggle") &&
    method === "POST"
  ) {
    const id = decodeURIComponent(
      pathname.slice("/api/favorites/".length, -"/toggle".length)
    );
    const exists = state.favorites.includes(id);
    state.favorites = exists
      ? state.favorites.filter((x) => x !== id)
      : [...state.favorites, id];
    await saveState(state, env, headers, isHttps);
    return json({ favorited: !exists }, 200, headers);
  }

  return json({ error: "Not found" }, 404);
}

export async function handlePlaylistRequest(context: PagesContext): Promise<Response> {
  const { request: req, env } = context;
  const url = new URL(req.url);
  const state = await loadState(req, env);

  const qParam = url.searchParams.get("q") || "auto";
  const onlyFav = url.searchParams.get("fav") === "1";
  const includeEpg = url.searchParams.get("epg") !== "0";
  const enableCatchup = url.searchParams.get("catchup") === "1";
  const langRaw = url.searchParams.get("lang")?.trim();
  const catRaw = url.searchParams.get("cat")?.trim();
  const code = url.searchParams.get("code") || "";

  const langFilter = langRaw
    ? new Set(langRaw.split(",").map((s) => s.trim().toLowerCase()))
    : null;
  const catFilter = catRaw
    ? new Set(catRaw.split(",").map((s) => s.trim().toLowerCase()))
    : null;

  const filtered = CHANNELS.filter((ch) => {
    if (onlyFav && !state.favorites.includes(ch.id)) return false;
    if (langFilter && !langFilter.has(ch.language.toLowerCase())) return false;
    if (catFilter && !catFilter.has(ch.group.toLowerCase())) return false;
    return true;
  });

  const lines: string[] = [];
  const headerAttrs = includeEpg ? ` url-tvg="${url.origin}/epg.xml"` : "";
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

  return new Response(lines.join("\n") + "\n", {
    status: 200,
    headers: {
      "Content-Type": "audio/x-mpegurl; charset=utf-8",
      "Content-Disposition": 'inline; filename="jtv-playlist.m3u"',
    },
  });
}

export async function handleEpgXmlRequest(context?: PagesContext): Promise<Response> {
  const state = context ? await loadState(context.request, context.env) : defaultState();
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
    const progs = await getWorkerProgramsForChannel(state, ch.id);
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

  return new Response(out.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
