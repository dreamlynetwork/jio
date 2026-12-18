import { useEffect, useState } from "react";
import { Check, Copy, Moon, Plus, RefreshCw, Sun, Trash2 } from "lucide-react";
import { api, type AccessCode, type AdminStatus, type ProblemReport } from "../api";
import { M3uBuilder } from "../components/M3uBuilder";

const ACCENTS = [
  ["amber", "#f0a12e"],
  ["purple", "#b48cff"],
  ["blue", "#6ca8ff"],
  ["green", "#5fcb86"],
  ["rose", "#ff7a90"],
  ["teal", "#3cc8c0"],
] as const;

export function AccountPage({
  theme,
  onToggleTheme,
}: {
  theme: "dark" | "light";
  onToggleTheme: () => void;
}) {
  const [st, setSt] = useState<AdminStatus | null>(null);
  const [mobile, setMobile] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<1 | 2>(1);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [authEnabled, setAuthEnabled] = useState(false);
  const [newPw, setNewPw] = useState("");
  const [upstream, setUpstream] = useState("");

  const load = () => {
    api
      .adminStatus()
      .then((s) => {
        setSt(s);
        setUpstream(s.upstreamUrl ?? "");
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
    api.setupState().then((s) => setAuthEnabled(s.authEnabled)).catch(() => {});
  }, []);

  const run = async (fn: () => Promise<unknown>, okMsg: string) => {
    setMsg(null);
    try {
      await fn();
      setMsg({ text: okMsg, ok: true });
      load();
    } catch (e: unknown) {
      setMsg({ text: (e as Error).message, ok: false });
    }
  };

  return (
    <div className="max-w-5xl 2xl:max-w-6xl mx-auto p-3.5 sm:p-6 space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Account &amp; Server</h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Manage Jio credentials, TV device access codes, EPG ingestion, dashboard security, and interface appearance.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-5 items-start">
        <div className="space-y-5">
          <div className="surface-panel">
            <h2 className="text-lg font-semibold">Jio Account</h2>
            <p className="text-sm text-[var(--muted)] mt-1">
              {st?.loggedIn ? (
                <>
                  Connected as <span className="font-mono text-[var(--fg)]">{st.mobile}</span>
                  {st.updatedAt ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>updated {new Date(st.updatedAt).toLocaleString()}</span>
                    </>
                  ) : null}
                </>
              ) : (
                "Not signed in — sign in with your mobile number and OTP to link credentials."
              )}
            </p>

            {st?.loggedIn && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 mt-4 text-xs border-t border-[var(--border)] pt-3">
                <dt className="text-[var(--subtle)]">CRM ID</dt>
                <dd className="font-mono truncate">{st.crmid || "—"}</dd>
                <dt className="text-[var(--subtle)]">User ID</dt>
                <dd className="font-mono truncate">{st.userId || "—"}</dd>
                <dt className="text-[var(--subtle)]">Device ID</dt>
                <dd className="font-mono truncate">{st.deviceId || "—"}</dd>
              </dl>
            )}

            {st?.loggedIn ? (
              <div className="flex flex-wrap gap-2 mt-4">
                <button
                  className="btn-secondary btn-sm"
                  onClick={() => run(api.refresh, "Session tokens refreshed.")}
                >
                  <RefreshCw size={14} />
                  <span>Refresh session</span>
                </button>
                <button
                  className="btn-ghost btn-sm text-[var(--error)]"
                  onClick={() => run(api.logoutJio, "Signed out of Jio account.")}
                >
                  Sign out
                </button>
              </div>
            ) : step === 1 ? (
              <div className="flex flex-col sm:flex-row gap-2 mt-4">
                <input
                  className="input flex-1"
                  placeholder="10-digit mobile number"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                />
                <button
                  className="btn-primary w-full sm:w-auto"
                  onClick={() =>
                    run(async () => {
                      await api.sendOtp(mobile);
                      setStep(2);
                    }, "OTP sent (use 123456 in standalone mode).")
                  }
                >
                  Send OTP
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row flex-wrap gap-2 mt-4">
                <input
                  className="input font-mono flex-1 min-w-[140px]"
                  placeholder="6-digit OTP"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                />
                <div className="flex gap-2">
                  <button
                    className="btn-primary flex-1 sm:flex-none"
                    onClick={() =>
                      run(async () => {
                        await api.verifyOtp(mobile, otp);
                        setStep(1);
                        setOtp("");
                      }, "Signed in — connected TVs will sync automatically.")
                    }
                  >
                    Verify
                  </button>
                  <button className="btn-ghost" onClick={() => setStep(1)}>
                    Back
                  </button>
                </div>
              </div>
            )}

            {msg && (
              <p
                className={`text-sm mt-3 ${
                  msg.ok ? "text-[var(--success)]" : "text-[var(--error)]"
                }`}
              >
                {msg.text}
              </p>
            )}
          </div>

          <AppearanceCard theme={theme} onToggleTheme={onToggleTheme} />
          <HttpsCard />
        </div>

        <div className="space-y-5">
          <EpgCard />

          <div className="surface-panel">
            <h2 className="text-lg font-semibold">Dashboard Security</h2>
            {authEnabled ? (
              <div className="mt-2">
                <p className="text-sm text-[var(--muted)] mb-3">
                  Dashboard is currently protected by an admin password.
                </p>
                <button
                  className="btn-secondary"
                  onClick={() =>
                    run(async () => {
                      await api.disableAuth();
                      setAuthEnabled(false);
                    }, "Password removed — dashboard is open on LAN.")
                  }
                >
                  Remove password
                </button>
              </div>
            ) : (
              <div className="mt-2">
                <p className="text-sm text-[var(--muted)] mb-3">
                  No password configured — open on your local network. Add a password before exposing externally.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    className="input flex-1"
                    type="password"
                    placeholder="New password (min 4 chars)"
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                  />
                  <button
                    className="btn-secondary w-full sm:w-auto"
                    onClick={() =>
                      run(async () => {
                        await api.setPassword(newPw);
                        setNewPw("");
                        setAuthEnabled(true);
                      }, "Admin password enabled.")
                    }
                  >
                    Set password
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="surface-panel">
            <h2 className="text-lg font-semibold">Upstream Server</h2>
            <p className="text-sm text-[var(--muted)] mt-1">
              Optional remote JTV Server endpoint for relaying credentials or external proxy feeds.
            </p>
            <div className="flex flex-col sm:flex-row gap-2 mt-3">
              <input
                className="input font-mono text-xs flex-1"
                placeholder="https://jtv.local:8443 (leave blank for built-in)"
                value={upstream}
                onChange={(e) => setUpstream(e.target.value)}
              />
              <button
                className="btn-secondary w-full sm:w-auto"
                onClick={() =>
                  run(() => api.setUpstream(upstream), "Upstream configuration saved.")
                }
              >
                Save
              </button>
            </div>
          </div>
        </div>
      </div>

      <CodesCard />
      <M3uBuilder />
      <ReportsCard />
    </div>
  );
}

function EpgCard() {
  const [cfg, setCfg] = useState<{
    mode: "native" | "xmltv";
    url: string;
    status: string;
    lastSync: number;
    channels: number;
  } | null>(null);
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () =>
    api
      .epgConfig()
      .then((c) => {
        setCfg(c);
        setUrl(c.url);
      })
      .catch(() => {});

  useEffect(() => {
    load();
  }, []);

  const save = async (mode: "native" | "xmltv") => {
    setMsg(mode === "xmltv" && url.trim() ? "Syncing XMLTV feed…" : "");
    setBusy(true);
    try {
      await api.setEpgConfig(mode, url.trim());
      await load();
      setMsg(mode === "xmltv" && url.trim() ? "XMLTV feed saved and synced." : "Saved.");
    } catch (e: unknown) {
      setMsg((e as Error).message);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const refresh = async () => {
    setMsg("Syncing XMLTV feed…");
    setBusy(true);
    try {
      const r = await api.refreshEpg(url.trim());
      setMsg(`Synced ${r.channels} channels.`);
      await load();
    } catch (e: unknown) {
      setMsg((e as Error).message);
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (!cfg) return null;

  return (
    <div className="surface-panel">
      <h2 className="text-lg font-semibold">EPG Source</h2>
      <p className="text-sm text-[var(--muted)] mt-1">
        Native uses the built-in per-channel guide. XMLTV downloads an external <code className="text-xs">.xml</code> or <code className="text-xs">.xml.gz</code> feed.
      </p>

      <div className="seg-group mt-3">
        <button
          className={`seg-btn ${cfg.mode === "native" ? "active" : ""}`}
          disabled={busy}
          onClick={() => save("native")}
        >
          Native
        </button>
        <button
          className={`seg-btn ${cfg.mode === "xmltv" ? "active" : ""}`}
          disabled={busy}
          onClick={() => save("xmltv")}
        >
          XMLTV
        </button>
      </div>

      <label className="block text-sm text-[var(--muted)] mt-3 mb-1.5">XMLTV URL</label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          className="input font-mono text-xs flex-1"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://avkb.short.gy/epg.xml.gz"
        />
        <button className="btn-secondary w-full sm:w-auto" disabled={busy} onClick={() => save(cfg.mode)}>
          {busy ? "Syncing…" : "Save"}
        </button>
      </div>

      {cfg.mode === "xmltv" && (
        <div className="flex flex-wrap items-center gap-3 mt-3">
          <button className="btn-secondary btn-sm" disabled={busy} onClick={refresh}>
            {busy ? "Syncing…" : "Refresh now"}
          </button>
          <span className="text-xs text-[var(--subtle)] font-mono">
            {cfg.status}
            {cfg.channels ? ` · ${cfg.channels} channels` : ""}
          </span>
        </div>
      )}

      {msg && <p className="text-sm text-[var(--muted)] mt-2">{msg}</p>}
    </div>
  );
}

function AppearanceCard({
  theme,
  onToggleTheme,
}: {
  theme: "dark" | "light";
  onToggleTheme: () => void;
}) {
  const [accent, setAccent] = useState(
    () => document.documentElement.getAttribute("data-accent") || "amber"
  );

  const pick = (a: string) => {
    document.documentElement.setAttribute("data-accent", a);
    try {
      localStorage.setItem("accent", a);
    } catch {
      // ignore
    }
    setAccent(a);
  };

  return (
    <div className="surface-panel">
      <h2 className="text-lg font-semibold">Appearance</h2>
      <p className="text-sm text-[var(--muted)] mt-1">
        Saved locally in this browser.
      </p>

      <div className="flex flex-wrap items-center gap-2.5 mt-4" role="radiogroup" aria-label="Accent colour">
        {ACCENTS.map(([name, hex]) => {
          const active = accent === name;
          return (
            <button
              key={name}
              role="radio"
              aria-checked={active}
              aria-label={name}
              title={name[0].toUpperCase() + name.slice(1)}
              onClick={() => pick(name)}
              className="w-9 h-9 rounded-md grid place-items-center border-2 transition-transform hover:scale-105 cursor-pointer"
              style={{
                background: hex,
                borderColor: active ? "var(--fg)" : "transparent",
              }}
            >
              {active && <Check size={16} className="text-black/85" strokeWidth={3} />}
            </button>
          );
        })}
      </div>

      <button className="btn-secondary mt-4" onClick={onToggleTheme}>
        {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
        <span>{theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}</span>
      </button>
    </div>
  );
}

function HttpsCard() {
  const [info, setInfo] = useState<{ httpsPort: number; hasCert: boolean } | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    api.https().then(setInfo).catch(() => {});
  }, []);

  const url = info ? `https://${location.hostname}:${info.httpsPort}` : "";

  return (
    <div className="surface-panel">
      <h2 className="text-lg font-semibold">HTTPS &amp; DRM Context</h2>
      <p className="text-sm text-[var(--muted)] mt-1">
        Widevine DRM streams require a secure HTTPS origin in desktop browsers.
      </p>
      {info && (
        <div className="flex flex-col sm:flex-row gap-2 mt-3">
          <input
            className="input font-mono text-xs flex-1"
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <button
            className="btn-secondary w-full sm:w-auto"
            onClick={() =>
              api
                .regenerateHttps()
                .then((r) => setMsg(r.note))
                .catch((e: unknown) => setMsg((e as Error).message))
            }
          >
            Rotate cert
          </button>
        </div>
      )}
      {msg && <p className="text-xs text-[var(--muted)] mt-2">{msg}</p>}
    </div>
  );
}

function CodesCard() {
  const [codes, setCodes] = useState<AccessCode[]>([]);
  const [name, setName] = useState("");
  const [manual, setManual] = useState("");
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  const load = () =>
    api
      .codes()
      .then((r) => setCodes(Array.isArray(r?.codes) ? r.codes : []))
      .catch(() => {});
  useEffect(() => {
    load();
  }, []);

  const add = async () => {
    setErr("");
    try {
      await api.addCode({ name: name || "TV Device", code: manual.trim() || undefined });
      setName("");
      setManual("");
      load();
    } catch (e: unknown) {
      setErr((e as Error).message);
    }
  };

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      // ignore
    }
  };

  const remove = async (code: string) => {
    setErr("");
    try {
      await api.deleteCode(code);
      setConfirming(null);
      load();
    } catch (e: unknown) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="surface-panel">
      <h2 className="text-lg font-semibold">TV Access Codes</h2>
      <p className="text-sm text-[var(--muted)] mt-1">
        Issue one short code per TV or set-top box so you can revoke individual devices anytime.
      </p>

      {codes.length > 0 && (
        <div className="overflow-x-auto mt-4 border border-[var(--border)] rounded-md">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-2)] text-left text-xs font-medium text-[var(--subtle)]">
                <th className="py-2.5 px-3">Device name</th>
                <th className="py-2.5 px-3">Code</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {codes.map((c) => (
                <tr key={c.code} className="hover:bg-[var(--surface-2)]/60">
                  <td className="py-2.5 px-3 font-medium">{c.name}</td>
                  <td className="py-2.5 px-3 font-mono tracking-wider tabular-nums">
                    {c.code}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        className="icon-btn !w-8 !h-8"
                        title="Copy code"
                        onClick={() => copy(c.code)}
                      >
                        {copied === c.code ? (
                          <Check size={14} className="text-[var(--success)]" />
                        ) : (
                          <Copy size={14} />
                        )}
                      </button>
                      {confirming === c.code ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            className="btn-danger btn-sm"
                            onClick={() => remove(c.code)}
                          >
                            Revoke
                          </button>
                          <button
                            className="btn-ghost btn-sm"
                            onClick={() => setConfirming(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          className="icon-btn !w-8 !h-8 hover:!text-[var(--error)]"
                          title="Delete code"
                          onClick={() => setConfirming(c.code)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-2.5 mt-4">
        <div className="w-full sm:w-auto sm:flex-1 sm:min-w-[180px]">
          <label className="block text-xs text-[var(--muted)] mb-1">Device name</label>
          <input
            className="input"
            placeholder="e.g. Living Room TV"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="w-full sm:w-44">
          <label className="block text-xs text-[var(--muted)] mb-1">Code (optional)</label>
          <input
            className="input font-mono uppercase"
            placeholder="Auto-generate"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
          />
        </div>
        <button className="btn-primary w-full sm:w-auto" onClick={add}>
          <Plus size={15} />
          <span>Add code</span>
        </button>
      </div>
      {err && <p className="text-sm text-[var(--error)] mt-2">{err}</p>}
    </div>
  );
}

function ReportsCard() {
  const [reports, setReports] = useState<ProblemReport[]>([]);

  const load = () =>
    api
      .reports()
      .then((r) => setReports(Array.isArray(r?.reports) ? r.reports : []))
      .catch(() => {});
  useEffect(() => {
    load();
  }, []);

  if (reports.length === 0) return null;

  return (
    <div className="surface-panel">
      <h2 className="text-lg font-semibold">Problem Reports</h2>
      <p className="text-sm text-[var(--muted)] mt-1">
        Crash and ANR diagnostics uploaded by connected TV clients (tokens redacted).
      </p>
      <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md mt-4">
        {reports.map((r) => (
          <details key={r.id} className="p-3.5 min-w-0">
            <summary className="cursor-pointer text-sm flex flex-wrap gap-x-3 gap-y-1 items-center list-none">
              <span
                className={`text-[11px] font-mono font-semibold uppercase tracking-wider ${
                  r.kind === "crash" || r.kind === "native"
                    ? "text-[var(--error)]"
                    : "text-[var(--accent)]"
                }`}
              >
                {r.kind}
              </span>
              <span className="font-mono tabular-nums text-xs text-[var(--muted)]">
                {new Date(r.at).toLocaleString()}
              </span>
              <span className="text-xs text-[var(--subtle)]">
                {r.device} · Android {r.android} · v{r.appVersion}
              </span>
              <button
                className="icon-btn !w-8 !h-8 ml-auto hover:!text-[var(--error)]"
                title="Delete report"
                onClick={async (e) => {
                  e.preventDefault();
                  try {
                    await api.deleteReport(r.id);
                  } catch {
                    // ignore
                  }
                  load();
                }}
              >
                <Trash2 size={14} />
              </button>
            </summary>
            <pre className="mt-3 p-3 rounded bg-[var(--bg)] border border-[var(--border)] text-xs font-mono text-[var(--muted)] whitespace-pre-wrap break-all max-h-72 overflow-auto">
              {r.text}
            </pre>
          </details>
        ))}
      </div>
    </div>
  );
}
