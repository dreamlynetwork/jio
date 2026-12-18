import { useEffect, useState } from "react";
import { Navigate, NavLink, Outlet, Route, Routes } from "react-router-dom";
import { LogOut, Moon, Sun } from "lucide-react";
import { api } from "./api";
import { AccountPage } from "./pages/AccountPage";
import { ChannelsPage } from "./pages/ChannelsPage";
import { GuidePage } from "./pages/GuidePage";
import { WatchPage } from "./pages/PlayerPage";
import { PlaylistsPage } from "./pages/PlaylistsPage";

function useTheme() {
  const [theme, setTheme] = useState<"dark" | "light">(
    ((document.documentElement.getAttribute("data-theme") as "dark" | "light") || "dark")
  );

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    const root = document.documentElement;
    root.setAttribute("data-theme", next);
    if (next === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
    try {
      localStorage.setItem("theme", next);
    } catch {
      // ignore
    }
    setTheme(next);
  };

  return { theme, toggle };
}

export default function App() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [state, setState] = useState<{ needsSetup: boolean; authEnabled: boolean } | null>(null);
  const { theme, toggle } = useTheme();

  const refreshAuth = () => {
    api.setupState().then(setState).catch(() => setState({ needsSetup: false, authEnabled: false }));
    api.adminStatus().then(() => setAuthed(true)).catch(() => setAuthed(false));
  };

  useEffect(() => {
    refreshAuth();
  }, []);

  if (authed === null || state === null) {
    return (
      <div className="grid place-items-center min-h-dvh h-full text-sm text-[var(--muted)]">
        Loading JTV Server…
      </div>
    );
  }

  if (state.needsSetup && !authed) {
    return (
      <SetupWizard
        onDone={() => {
          setState({ needsSetup: false, authEnabled: true });
          setAuthed(true);
        }}
      />
    );
  }

  if (state.authEnabled && !authed) {
    return <Login onLogin={() => setAuthed(true)} />;
  }

  return (
    <Routes>
      <Route
        element={
          <Layout
            theme={theme}
            onToggleTheme={toggle}
            authEnabled={state.authEnabled}
            onLogout={() => setAuthed(false)}
          />
        }
      >
        <Route index element={<Navigate to="/channels" replace />} />
        <Route path="channels" element={<ChannelsPage />} />
        <Route path="guide" element={<GuidePage />} />
        <Route path="watch" element={<WatchPage />} />
        <Route path="watch/:id" element={<WatchPage />} />
        <Route path="playlists" element={<PlaylistsPage />} />
        <Route
          path="account"
          element={<AccountPage theme={theme} onToggleTheme={toggle} />}
        />
        <Route path="*" element={<Navigate to="/channels" replace />} />
      </Route>
    </Routes>
  );
}

function Layout({
  theme,
  onToggleTheme,
  authEnabled,
  onLogout,
}: {
  theme: "dark" | "light";
  onToggleTheme: () => void;
  authEnabled: boolean;
  onLogout: () => void;
}) {
  const logout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    onLogout();
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `text-[13px] sm:text-sm font-medium whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
      isActive
        ? "text-[var(--fg)] border-[var(--accent)]"
        : "text-[var(--muted)] border-transparent hover:text-[var(--fg)]"
    }`;

  return (
    <div className="h-full flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="flex items-center justify-between gap-3 sm:gap-6 lg:gap-8 px-3 sm:px-6 lg:px-8 h-14 border-b border-[var(--border)] bg-[var(--surface)] shrink-0">
        {/* Zone 1: Brand Title */}
        <NavLink
          to="/channels"
          className="flex items-center gap-2 sm:gap-2.5 text-sm sm:text-base font-semibold tracking-tight text-[var(--fg)] whitespace-nowrap shrink-0"
          style={{ fontFamily: "var(--font-display)" }}
        >
          <img src="/favicon.svg" alt="" className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
          <span>JTV Server</span>
        </NavLink>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav className="flex items-center gap-3.5 sm:gap-6 md:gap-7 overflow-x-auto no-scrollbar min-w-0">
          <NavLink to="/channels" className={navClass}>
            Channels
          </NavLink>
          <NavLink to="/guide" className={navClass}>
            Guide
          </NavLink>
          <NavLink to="/playlists" className={navClass}>
            Playlists
          </NavLink>
          <NavLink to="/account" className={navClass}>
            Account
          </NavLink>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="shrink-0">
          {authEnabled ? (
            <button
              className="btn-secondary btn-sm"
              onClick={logout}
              title="Sign out of dashboard"
              aria-label="Sign out of dashboard"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          ) : (
            <button
              className="btn-secondary btn-sm"
              onClick={onToggleTheme}
              title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            >
              {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
              <span className="hidden sm:inline">
                {theme === "dark" ? "Light" : "Dark"}
              </span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}

function SetupWizard({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const go = async (fn: () => Promise<unknown>) => {
    setErr("");
    setBusy(true);
    try {
      await fn();
      onDone();
    } catch (e: unknown) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const create = () => {
    if (pw.length < 4) return setErr("Use at least 4 characters.");
    if (pw !== pw2) return setErr("Passwords do not match.");
    return go(() => api.setup({ password: pw }));
  };

  return (
    <div className="grid place-items-center min-h-dvh h-full p-4 sm:p-6">
      <div className="surface-panel w-full max-w-sm">
        <h1 className="text-xl font-semibold">Welcome to JTV Server</h1>
        <p className="text-sm text-[var(--muted)] mt-1 mb-5">
          First run — choose an admin password or continue in open LAN mode.
        </p>

        <label className="block text-sm text-[var(--muted)] mb-1.5">Admin password</label>
        <input
          className="input"
          type="password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
        />

        <label className="block text-sm text-[var(--muted)] mt-3 mb-1.5">
          Confirm password
        </label>
        <input
          className="input"
          type="password"
          value={pw2}
          onChange={(e) => setPw2(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && create()}
        />

        <button className="btn-primary w-full mt-4" disabled={busy} onClick={create}>
          Create &amp; continue
        </button>
        <button
          className="btn-secondary w-full mt-2"
          disabled={busy}
          onClick={() => go(() => api.setup({ disableAuth: true }))}
        >
          Continue without password
        </button>
        {err && <p className="text-sm text-[var(--error)] mt-3">{err}</p>}
      </div>
    </div>
  );
}

function Login({ onLogin }: { onLogin: () => void }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr("");
    setBusy(true);
    try {
      await api.login(pw);
      onLogin();
    } catch (e: unknown) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid place-items-center min-h-dvh h-full p-4 sm:p-6">
      <div className="surface-panel w-full max-w-sm">
        <h1 className="text-xl font-semibold">JTV Server</h1>
        <p className="text-sm text-[var(--muted)] mt-1 mb-5">Sign in to access the dashboard.</p>
        <label className="block text-sm text-[var(--muted)] mb-1.5">Admin password</label>
        <input
          className="input"
          type="password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
        />
        <button className="btn-primary w-full mt-4" disabled={busy} onClick={submit}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
        {err && <p className="text-sm text-[var(--error)] mt-3">{err}</p>}
      </div>
    </div>
  );
}
