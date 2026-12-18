import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, Eye, EyeOff } from "lucide-react";
import { api, type AccessCode, type Channel } from "../api";

const QUALITIES = [
  { v: "auto", label: "Auto (adaptive)" },
  { v: "1080", label: "Up to 1080p" },
  { v: "720", label: "Up to 720p" },
  { v: "480", label: "Up to 480p" },
  { v: "360", label: "Up to 360p" },
];

function useToggleSet(): [Set<string>, (v: string) => void, () => void] {
  const [set, setSet] = useState<Set<string>>(new Set());
  const toggle = (v: string) =>
    setSet((s) => {
      const n = new Set(s);
      if (n.has(v)) n.delete(v);
      else n.add(v);
      return n;
    });
  return [set, toggle, () => setSet(new Set())];
}

function CheckList({
  options,
  selected,
  onToggle,
}: {
  options: string[];
  selected: Set<string>;
  onToggle: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-1 max-h-48 overflow-auto rounded-md border border-[var(--border)] p-1.5 sm:p-2 bg-[var(--surface-2)]">
      {options.map((o) => {
        const active = selected.has(o);
        return (
          <button
            key={o}
            type="button"
            onClick={() => onToggle(o)}
            className="flex items-center gap-2 min-w-0 text-left px-1.5 sm:px-2 py-1.5 rounded text-[13px] sm:text-sm hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
          >
            <span
              className={`w-4 h-4 shrink-0 rounded-sm grid place-items-center border transition-colors ${
                active
                  ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]"
                  : "border-[var(--border-strong)]"
              }`}
            >
              {active && <Check size={12} strokeWidth={3} />}
            </span>
            <span className="truncate">{o}</span>
          </button>
        );
      })}
    </div>
  );
}

export function M3uBuilder() {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [codes, setCodes] = useState<AccessCode[]>([]);
  const [authEnabled, setAuthEnabled] = useState(false);
  const [code, setCode] = useState("");
  const [langs, toggleLang, clearLangs] = useToggleSet();
  const [cats, toggleCat, clearCats] = useToggleSet();
  const [quality, setQuality] = useState("auto");
  const [onlyFav, setOnlyFav] = useState(false);
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [epg, setEpg] = useState(true);
  const [catchup, setCatchup] = useState(true);
  const [hd, setHd] = useState(true);
  const [copied, setCopied] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);

  useEffect(() => {
    api
      .channels()
      .then((r) => setChannels(Array.isArray(r?.channels) ? r.channels : []))
      .catch(() => {});
    api
      .codes()
      .then((r) => {
        const list = Array.isArray(r?.codes) ? r.codes : [];
        setCodes(list);
        if (list.length) setCode(list[0].code);
      })
      .catch(() => {});
    api.setupState().then((s) => setAuthEnabled(Boolean(s?.authEnabled))).catch(() => {});
    api
      .favorites()
      .then((r) => setFavs(new Set(Array.isArray(r?.ids) ? r.ids : [])))
      .catch(() => {});
  }, []);

  const languages = useMemo(
    () => Array.from(new Set(channels.map((c) => c.language).filter(Boolean))).sort(),
    [channels]
  );
  const categories = useMemo(
    () => Array.from(new Set(channels.map((c) => c.group).filter(Boolean))).sort(),
    [channels]
  );

  const matchCount = useMemo(
    () =>
      channels.filter(
        (c) =>
          (!onlyFav || favs.has(c.id)) &&
          (langs.size === 0 || langs.has(c.language)) &&
          (cats.size === 0 || cats.has(c.group))
      ).length,
    [channels, onlyFav, favs, langs, cats]
  );

  const path = useMemo(() => {
    const p = new URLSearchParams();
    if (code) p.set("code", code);
    if (quality !== "auto") p.set("q", quality);
    if (onlyFav) p.set("fav", "1");
    if (!epg) p.set("epg", "0");
    if (catchup) p.set("catchup", "1");
    if (!hd) p.set("hd", "0");
    if (langs.size) p.set("lang", Array.from(langs).sort().join(","));
    if (cats.size) p.set("cat", Array.from(cats).sort().join(","));
    const qs = p.toString();
    return `/playlist.m3u${qs ? `?${qs}` : ""}`;
  }, [code, quality, onlyFav, epg, catchup, hd, langs, cats]);

  const url = `${window.location.origin}${path}`;

  useEffect(() => {
    if (preview === null) return;
    let live = true;
    setPreviewBusy(true);
    fetch(path)
      .then((r) => r.text())
      .then((t) => {
        if (live) setPreview(t);
      })
      .catch(() => {})
      .finally(() => {
        if (live) setPreviewBusy(false);
      });
    return () => {
      live = false;
    };
  }, [path, preview !== null]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const togglePreview = () => {
    if (preview !== null) {
      setPreview(null);
      return;
    }
    setPreviewBusy(true);
    fetch(path)
      .then((r) => r.text())
      .then((t) => setPreview(t))
      .catch(() => setPreview("# Failed to load playlist preview"))
      .finally(() => setPreviewBusy(false));
  };

  return (
    <div className="surface-panel">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">M3U Playlist Builder</h2>
          <p className="text-sm text-[var(--muted)] mt-1">
            Build a custom playlist URL for VLC, Kodi, TiviMate, or OTT Navigator.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-[var(--subtle)]">
          {matchCount} / {channels.length} channels matched
        </div>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5 mt-5">
        <div className="md:col-span-2 lg:col-span-1 grid md:grid-cols-2 lg:flex lg:flex-col gap-4">
          <div>
            <label className="block text-sm text-[var(--muted)] mb-1.5">Access code</label>
            {codes.length > 0 ? (
              <select
                className="input"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              >
                {!authEnabled && <option value="">None (open LAN)</option>}
                {codes.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-xs text-[var(--subtle)]">
                {authEnabled ? "Add a TV access code first." : "No access code required."}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm text-[var(--muted)] mb-1.5">Max quality</label>
            <select
              className="input"
              value={quality}
              onChange={(e) => setQuality(e.target.value)}
            >
              {QUALITIES.map((q) => (
                <option key={q.v} value={q.v}>
                  {q.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 lg:col-span-1 grid sm:grid-cols-2 lg:grid-cols-1 gap-2 pt-1">
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={onlyFav}
                onChange={(e) => setOnlyFav(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Favourites only</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={epg}
                onChange={(e) => setEpg(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>
                Include EPG guide (<code className="text-xs">url-tvg</code>)
              </span>
            </label>
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={catchup}
                onChange={(e) => setCatchup(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Enable catch-up tags (TiviMate)</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={hd}
                onChange={(e) => setHd(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Full HD streams (Kodi / TiviMate)</span>
            </label>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-sm text-[var(--muted)]">
              Languages{langs.size ? ` · ${langs.size}` : " · all"}
            </label>
            {langs.size > 0 && (
              <button
                type="button"
                onClick={clearLangs}
                className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <CheckList options={languages} selected={langs} onToggle={toggleLang} />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-sm text-[var(--muted)]">
              Categories{cats.size ? ` · ${cats.size}` : " · all"}
            </label>
            {cats.size > 0 && (
              <button
                type="button"
                onClick={clearCats}
                className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <CheckList options={categories} selected={cats} onToggle={toggleCat} />
        </div>
      </div>

      <div className="mt-6 pt-5 border-t border-[var(--border)]">
        <label className="block text-sm text-[var(--muted)] mb-1.5">
          Generated Playlist URL
        </label>
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
          <input
            className="input font-mono text-xs w-full sm:flex-1 sm:min-w-[220px]"
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary flex-1 sm:flex-none" onClick={copy}>
              {copied ? <Check size={15} className="text-[var(--success)]" /> : <Copy size={15} />}
              <span>{copied ? "Copied" : "Copy URL"}</span>
            </button>
            <button type="button" className="btn-secondary flex-1 sm:flex-none" onClick={togglePreview}>
              {preview !== null ? <EyeOff size={15} /> : <Eye size={15} />}
              <span>{preview !== null ? "Hide preview" : "Preview"}</span>
            </button>
            <a className="btn-primary w-full sm:w-auto" href={path} download="jtv-playlist.m3u">
              <Download size={15} />
              <span>Download .m3u</span>
            </a>
          </div>
        </div>
        <p className="text-xs text-[var(--subtle)] mt-2">
          Add the URL as a remote playlist in your IPTV player so channel updates and EPG guide sync automatically.
        </p>

        {preview !== null && (
          <pre className="mt-4 p-4 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs font-mono text-[var(--muted)] max-h-64 overflow-auto whitespace-pre-wrap break-all">
            {previewBusy ? "Generating playlist…" : preview}
          </pre>
        )}
      </div>
    </div>
  );
}
