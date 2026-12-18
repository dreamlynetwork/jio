import Hls from "hls.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Maximize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  Settings,
  Volume2,
  VolumeX,
} from "lucide-react";
import { api, type Channel, type EpgProgram } from "../api";
import {
  cardFor,
  cardLanguages,
  feedFor,
  loadChannels,
  pushRecent,
  setPrefFeedLang,
  type Card,
} from "../channels";
import { ChannelEmblem } from "../components/ChannelEmblem";
import { useLangFilter } from "../components/Filters";
import { DateTabs, daysFromPrograms, sameDay } from "../dates";

const typing = (e: KeyboardEvent) =>
  e.ctrlKey ||
  e.metaKey ||
  e.altKey ||
  /^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName ?? "");

const fmt = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function WatchPage() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const [chs, setChs] = useState<{ all: Channel[]; cards: Card[] }>({ all: [], cards: [] });
  const [langs] = useLangFilter();

  useEffect(() => {
    loadChannels()
      .then((data) => {
        setChs(data);
        if (!id && data.cards.length > 0) {
          nav(`/watch/${feedFor(data.cards[0])}`, { replace: true });
        }
      })
      .catch(() => {});
  }, [id, nav]);

  const card = useMemo(() => cardFor(chs.cards, id), [chs, id]);
  const name = chs.all.find((c) => c.id === id)?.name ?? card?.name ?? `Channel ${id}`;

  useEffect(() => {
    if (card) pushRecent(card.id);
  }, [card]);

  const list = useMemo(
    () =>
      chs.cards.filter(
        (c) => c === card || langs.size === 0 || cardLanguages(c).some((l) => langs.has(l))
      ),
    [chs, langs, card]
  );

  const open = useCallback(
    (c: Card) => nav(`/watch/${feedFor(c)}`, { replace: true }),
    [nav]
  );

  const [programs, setPrograms] = useState<EpgProgram[]>([]);
  const [cid, setCid] = useState(id);
  const [catchTitle, setCatchTitle] = useState<string | null>(null);
  const [playingStart, setPlayingStart] = useState<number | null>(null);

  useEffect(() => {
    if (!id) return;
    setCid(id);
    setCatchTitle(null);
    setPlayingStart(null);
    setPrograms([]);
    api
      .epg(id)
      .then((r) => setPrograms(Array.isArray(r?.programs) ? r.programs : []))
      .catch(() => setPrograms([]));
  }, [id]);

  const now = Date.now();
  const current = useMemo(
    () => programs.find((p) => p.startMs <= now && p.stopMs > now),
    [programs, now]
  );
  const canRestart = !catchTitle && current && now - current.startMs >= 120_000;

  const playCatchup = (p: EpgProgram, untilMs = p.stopMs) => {
    const payload = {
      c: id,
      s: p.srno ?? "",
      p: p.showId ?? "",
      b: p.startMs,
      e: untilMs,
      t: p.showtime ?? "",
    };
    const b64 = btoa(JSON.stringify(payload))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    setCid(`cu.${b64}`);
    setCatchTitle(p.title);
    setPlayingStart(p.startMs);
  };

  const goLive = () => {
    setCid(id);
    setCatchTitle(null);
    setPlayingStart(null);
  };

  const [digits, setDigits] = useState("");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e) || !list.length) return;
      const step =
        e.key === "ArrowUp" || e.key === "PageUp"
          ? -1
          : e.key === "ArrowDown" || e.key === "PageDown"
            ? 1
            : 0;
      if (step) {
        e.preventDefault();
        const i = list.findIndex((c) => c === card);
        open(list[(i + step + list.length) % list.length]);
      } else if (/^[0-9]$/.test(e.key)) {
        setDigits((d) => (d + e.key).slice(-4));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [list, card, open]);

  useEffect(() => {
    if (!digits) return;
    const t = window.setTimeout(() => {
      const n = Number(digits);
      setDigits("");
      const hit = chs.cards.find(
        (c) => c.channelNumber === n || c.variants?.some((v) => v.channel.channelNumber === n)
      );
      if (!hit) return;
      const v = hit.variants?.find((x) => x.channel.channelNumber === n);
      nav(`/watch/${v ? v.channel.id : feedFor(hit)}`, { replace: true });
    }, 1100);
    return () => window.clearTimeout(t);
  }, [digits, chs, nav]);

  const [side, setSide] = useState<"guide" | "channels">(() => {
    try {
      return localStorage.getItem("watchSide") === "channels" ? "channels" : "guide";
    } catch {
      return "guide";
    }
  });
  const pickSide = (s: "guide" | "channels") => {
    setSide(s);
    try {
      localStorage.setItem("watchSide", s);
    } catch {
      // ignore
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <button className="btn-ghost btn-sm mb-4" onClick={() => nav("/channels")}>
        <ArrowLeft size={15} />
        <span>All channels</span>
      </button>

      <div className="grid lg:grid-cols-[1fr_360px] gap-6 items-start">
        <div className="min-w-0">
          {cid ? (
            <PlayerBox
              cid={cid}
              title={catchTitle ? `${name} · ${catchTitle}` : name}
              badge={digits}
            />
          ) : (
            <div className="aspect-video w-full rounded-lg bg-black border border-[var(--border)] grid place-items-center text-white/60 text-sm">
              Selecting channel…
            </div>
          )}

          <div className="surface-panel mt-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-3">
                  {card && <ChannelEmblem channel={card} size="sm" />}
                  <div className="min-w-0">
                    <h1 className="text-lg font-semibold truncate">
                      {card?.channelNumber ? (
                        <span className="font-mono tabular-nums text-[var(--subtle)] mr-2">
                          {card.channelNumber}
                        </span>
                      ) : null}
                      {name}
                    </h1>
                    {catchTitle ? (
                      <p className="text-sm text-[var(--muted)] mt-0.5 flex items-center gap-2">
                        <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--accent)]">
                          Catch-Up
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{catchTitle}</span>
                      </p>
                    ) : current ? (
                      <p className="text-sm text-[var(--muted)] mt-0.5 flex items-center gap-2">
                        <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--error)]">
                          Live
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{current.title}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-xs text-[var(--subtle)] shrink-0">
                          {fmt(current.startMs)}–{fmt(current.stopMs)}
                        </span>
                      </p>
                    ) : (
                      <p className="text-sm text-[var(--muted)] mt-0.5">
                        <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--error)] mr-2">
                          Live
                        </span>
                        Schedule unavailable
                      </p>
                    )}
                  </div>
                </div>

                {current?.description && !catchTitle && (
                  <p className="text-sm text-[var(--muted)] mt-3 leading-relaxed">
                    {current.description}
                  </p>
                )}
              </div>

              <div className="flex gap-2 shrink-0">
                {canRestart && (
                  <button
                    className="btn-secondary btn-sm"
                    onClick={() => playCatchup(current!, Date.now() - 60_000)}
                  >
                    <RotateCcw size={14} />
                    <span>Restart show</span>
                  </button>
                )}
                {catchTitle && (
                  <button className="btn-primary btn-sm" onClick={goLive}>
                    Go live
                  </button>
                )}
              </div>
            </div>

            {card?.variants && (
              <div className="flex flex-wrap items-center gap-1.5 mt-4 pt-4 border-t border-[var(--border)]">
                <span className="text-xs text-[var(--subtle)] mr-1.5">Feed language</span>
                {card.variants.map((v) => {
                  const active = v.channel.id === id;
                  return (
                    <button
                      key={v.channel.id}
                      onClick={() => {
                        setPrefFeedLang(v.lang);
                        nav(`/watch/${v.channel.id}`, { replace: true });
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--accent)] text-[var(--accent-fg)] border-transparent"
                          : "bg-[var(--surface-2)] text-[var(--muted)] border-[var(--border)] hover:text-[var(--fg)]"
                      }`}
                    >
                      {v.lang}
                    </button>
                  );
                })}
              </div>
            )}

            <p className="text-xs text-[var(--subtle)] mt-3 hidden md:block font-mono">
              Keys: ↑/↓ zap · digits jump · Space pause · ←/→ 10s · F fullscreen · M mute · P PiP
            </p>
          </div>
        </div>

        <aside className="min-w-0">
          <div className="seg-group mb-3">
            {(["guide", "channels"] as const).map((s) => (
              <button
                key={s}
                onClick={() => pickSide(s)}
                className={`seg-btn ${side === s ? "active" : ""}`}
              >
                {s === "guide" ? "Programme guide" : "Channels"}
              </button>
            ))}
          </div>

          {side === "guide" ? (
            <ProgrammeGuide
              programs={programs}
              playingStart={playingStart}
              onCatchup={playCatchup}
              onLive={goLive}
            />
          ) : (
            <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-lg bg-[var(--surface)] max-h-[68vh] overflow-y-auto">
              {list.map((c) => {
                const active = c === card;
                return (
                  <button
                    key={c.id}
                    onClick={() => open(c)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      active ? "bg-[var(--surface-2)]" : "hover:bg-[var(--surface-hover)]"
                    }`}
                  >
                    <ChannelEmblem channel={c} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-sm truncate ${
                          active ? "text-[var(--accent)] font-semibold" : "font-medium"
                        }`}
                      >
                        {c.name}
                      </div>
                      <div className="text-xs text-[var(--subtle)] truncate">
                        {c.channelNumber > 0 && (
                          <span className="font-mono tabular-nums mr-1.5">
                            {c.channelNumber}
                          </span>
                        )}
                        {c.group}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function ProgrammeGuide({
  programs,
  playingStart,
  onCatchup,
  onLive,
}: {
  programs: EpgProgram[];
  playingStart: number | null;
  onCatchup: (p: EpgProgram) => void;
  onLive: () => void;
}) {
  const days = useMemo(() => daysFromPrograms(programs), [programs]);
  const [day, setDay] = useState(0);

  useEffect(() => {
    setDay(days[0]?.key ?? 0);
  }, [days]);

  const now = Date.now();
  const curDay = days.find((d) => d.key === day) ?? days[0];
  const rows = useMemo(
    () => (curDay ? programs.filter((p) => sameDay(p.startMs, curDay.date)) : programs),
    [programs, curDay]
  );

  if (!programs.length) {
    return (
      <div className="surface-panel text-sm text-[var(--subtle)]">
        No programme schedule available for this channel.
      </div>
    );
  }

  return (
    <div>
      <div className="mb-2.5 overflow-x-auto no-scrollbar">
        <DateTabs days={days} value={day} onChange={setDay} />
      </div>
      <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-lg bg-[var(--surface)] max-h-[62vh] overflow-y-auto">
        {rows.map((p) => {
          const isNow = p.startMs <= now && p.stopMs > now;
          const isPast = p.stopMs <= now;
          const isPlaying =
            playingStart !== null ? p.startMs === playingStart : isNow;
          return (
            <button
              key={p.id}
              disabled={!isPast && !isNow}
              onClick={() => (isPast ? onCatchup(p) : isNow ? onLive() : undefined)}
              className={`w-full text-left px-3.5 py-2.5 transition-colors ${
                isPast || isNow
                  ? "hover:bg-[var(--surface-hover)] cursor-pointer"
                  : "opacity-55 cursor-default"
              } ${isPlaying ? "bg-[var(--surface-2)]" : ""}`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-[var(--subtle)]">
                <span>
                  {fmt(p.startMs)}–{fmt(p.stopMs)}
                </span>
                {isPlaying ? (
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                    {isNow ? "On Now" : "Playing"}
                  </span>
                ) : isPast ? (
                  <span className="text-[11px] text-[var(--muted)]">Catch-up</span>
                ) : null}
              </div>
              <div className="text-sm font-medium text-[var(--fg)] mt-0.5 truncate">
                {p.title}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface QualityOption {
  height: number;
  label: string;
}

function PlayerBox({
  cid,
  title,
  badge,
}: {
  cid: string;
  title: string;
  badge?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isCatchup, setIsCatchup] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(() => localStorage.getItem("muted") === "1");
  const [volume, setVolume] = useState(() => Number(localStorage.getItem("vol") ?? 1));
  const [controls, setControls] = useState(true);
  const [menu, setMenu] = useState(false);
  const [audioLangs, setAudioLangs] = useState<string[]>([]);
  const [curLang, setCurLang] = useState("");
  const [qualities, setQualities] = useState<QualityOption[]>([]);
  const [curQuality, setCurQuality] = useState<number>(0);
  const [lag, setLag] = useState(0);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const hideTimer = useRef<number | undefined>(undefined);

  const bumpControls = useCallback(() => {
    setControls(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setControls(false), 3000);
  }, []);

  useEffect(() => {
    bumpControls();
    return () => window.clearTimeout(hideTimer.current);
  }, [bumpControls]);

  useEffect(() => {
    let cancelled = false;
    const video = videoRef.current;
    if (!video) return;

    const cleanup = () => {
      hlsRef.current?.destroy();
      hlsRef.current = null;
      video.removeAttribute("src");
      video.load();
    };

    (async () => {
      setLoading(true);
      setError("");
      setAudioLangs([]);
      setQualities([]);
      setCurQuality(0);

      try {
        const info = await api.playInfo(cid);
        if (cancelled) return;
        setIsCatchup(info.isCatchup);

        const pref = readPrefQuality();

        if (Hls.isSupported()) {
          const hls = new Hls({
            enableWorker: true,
            lowLatencyMode: !info.isCatchup,
          });
          hlsRef.current = hls;
          hls.loadSource(info.url);
          hls.attachMedia(video);

          hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
            if (cancelled) return;
            const heights = Array.from(
              new Set(data.levels.map((l) => l.height).filter((h) => h > 0))
            ).sort((a, b) => b - a);
            setQualities([
              { height: 0, label: "Auto" },
              ...heights.map((h) => ({ height: h, label: `${h}p` })),
            ]);

            const targetH = prefTargetHeight(heights, pref);
            if (targetH) {
              const idx = hls.levels.findIndex((l) => l.height === targetH);
              if (idx >= 0) {
                hls.currentLevel = idx;
                setCurQuality(targetH);
              }
            }

            if (hls.audioTracks.length > 1) {
              const langsList = hls.audioTracks.map(
                (t) => t.name || t.lang || `Track ${t.id + 1}`
              );
              setAudioLangs(langsList);
              setCurLang(langsList[hls.audioTrack] ?? langsList[0]);
            }

            video.muted = muted;
            video.volume = volume;
            video.play().catch(() => {
              video.muted = true;
              setMuted(true);
              video.play().catch(() => {});
            });
            setLoading(false);
          });

          hls.on(Hls.Events.ERROR, (_evt, data) => {
            if (data.fatal && !cancelled) {
              setError("Stream unavailable — check network connectivity or upstream server.");
              setLoading(false);
            }
          });
        } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = info.url;
          video.muted = muted;
          video.volume = volume;
          video.play().catch(() => {});
          setLoading(false);
        } else {
          setError("HLS playback is not supported in this browser.");
          setLoading(false);
        }
      } catch (e: unknown) {
        if (!cancelled) {
          setError((e as Error).message || "Failed to load stream");
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [cid]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onPlay = () => setPaused(false);
    const onPause = () => setPaused(true);
    const onTime = () => {
      setPosition(v.currentTime || 0);
      if (Number.isFinite(v.duration) && v.duration > 0) {
        setDuration(v.duration);
      }
      const hls = hlsRef.current;
      if (hls && hls.liveSyncPosition && v.currentTime) {
        setLag(Math.max(0, hls.liveSyncPosition - v.currentTime));
      } else if (v.seekable.length > 0) {
        const end = v.seekable.end(v.seekable.length - 1);
        setLag(Math.max(0, end - v.currentTime));
      }
    };
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    v.addEventListener("timeupdate", onTime);
    return () => {
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("timeupdate", onTime);
    };
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }, []);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const next = !v.muted;
    v.muted = next;
    setMuted(next);
    try {
      localStorage.setItem("muted", next ? "1" : "0");
    } catch {
      // ignore
    }
  }, []);

  const onVolInput = (val: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = val;
    v.muted = val === 0;
    setVolume(val);
    setMuted(val === 0);
    try {
      localStorage.setItem("vol", String(val));
      localStorage.setItem("muted", val === 0 ? "1" : "0");
    } catch {
      // ignore
    }
  };

  const toggleFull = useCallback(() => {
    const el = boxRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else el.requestFullscreen().catch(() => {});
  }, []);

  const togglePip = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
    else v.requestPictureInPicture?.().catch(() => {});
  }, []);

  const goLiveEdge = () => {
    const v = videoRef.current;
    const hls = hlsRef.current;
    if (!v) return;
    if (hls?.liveSyncPosition) {
      v.currentTime = hls.liveSyncPosition;
    } else if (v.seekable.length > 0) {
      v.currentTime = v.seekable.end(v.seekable.length - 1);
    }
    v.play().catch(() => {});
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      if (e.key === " ") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "m" || e.key === "M") {
        toggleMute();
      } else if (e.key === "f" || e.key === "F") {
        toggleFull();
      } else if (e.key === "p" || e.key === "P") {
        togglePip();
      } else if (e.key === "ArrowLeft") {
        const v = videoRef.current;
        if (v) v.currentTime = Math.max(0, v.currentTime - 10);
      } else if (e.key === "ArrowRight") {
        const v = videoRef.current;
        if (v) v.currentTime = v.currentTime + 10;
      }
      bumpControls();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay, toggleMute, toggleFull, togglePip, bumpControls]);

  const pickLang = (label: string) => {
    const hls = hlsRef.current;
    if (hls) {
      const idx = audioLangs.indexOf(label);
      if (idx >= 0) hls.audioTrack = idx;
    }
    setCurLang(label);
    setMenu(false);
  };

  const pickQuality = (q: QualityOption) => {
    const hls = hlsRef.current;
    if (hls) {
      if (q.height === 0) {
        hls.currentLevel = -1;
      } else {
        const idx = hls.levels.findIndex((l) => l.height === q.height);
        if (idx >= 0) hls.currentLevel = idx;
      }
    }
    setCurQuality(q.height);
    setMenu(false);
  };

  const atLive = lag < 12;

  return (
    <div
      ref={boxRef}
      onMouseMove={bumpControls}
      onClick={() => setMenu(false)}
      className="player-box relative aspect-video w-full rounded-lg overflow-hidden bg-black border border-[var(--border)] select-none"
    >
      <video
        ref={videoRef}
        playsInline
        onClick={(e) => {
          e.stopPropagation();
          togglePlay();
          bumpControls();
        }}
        className="w-full h-full object-contain cursor-pointer"
      />

      {/* Top gradient overlay */}
      <div
        className={`absolute inset-x-0 top-0 p-3.5 bg-gradient-to-b from-black/75 to-transparent flex items-center justify-between transition-opacity duration-150 pointer-events-none ${
          controls ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="text-white text-sm font-medium truncate pr-4">{title}</div>
        {badge && (
          <div className="px-2.5 py-1 rounded bg-black/80 text-white font-mono text-lg font-semibold tabular-nums border border-white/20">
            {badge}
          </div>
        )}
      </div>

      {/* Loading / Error overlay */}
      {(loading || error) && (
        <div className="absolute inset-0 grid place-items-center bg-black/70 p-6 text-center">
          {error ? (
            <div className="max-w-md text-white space-y-2">
              <div className="text-sm font-medium">{error}</div>
              <button
                className="btn-secondary btn-sm"
                onClick={() => window.location.reload()}
              >
                Retry stream
              </button>
            </div>
          ) : (
            <div className="text-white/80 text-sm font-mono">Tuning stream…</div>
          )}
        </div>
      )}

      {/* Bottom controls */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute inset-x-0 bottom-0 flex flex-col gap-2 p-3 bg-gradient-to-t from-black/85 via-black/45 to-transparent transition-opacity duration-150 ${
          controls ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        {isCatchup && duration > 0 && (
          <div className="flex items-center gap-2.5 text-white text-xs font-mono tabular-nums">
            <span>{fmtDur(position)}</span>
            <input
              type="range"
              min={0}
              max={Math.max(1, duration)}
              step={1}
              value={Math.min(position, duration)}
              onChange={(e) => {
                const v = videoRef.current;
                const t = Number(e.target.value);
                if (v) {
                  v.currentTime = t;
                  setPosition(t);
                }
              }}
              className="flex-1 accent-[var(--accent)] cursor-pointer"
              title="Seek"
            />
            <span>{fmtDur(duration)}</span>
          </div>
        )}

        <div className="flex items-center gap-1.5 text-white">
          <button
            className="w-9 h-9 grid place-items-center rounded hover:bg-white/15 transition-colors cursor-pointer"
            onClick={togglePlay}
            title={paused ? "Play (Space)" : "Pause (Space)"}
          >
            {paused ? <Play size={18} fill="currentColor" /> : <Pause size={18} fill="currentColor" />}
          </button>

          <button
            className="w-9 h-9 grid place-items-center rounded hover:bg-white/15 transition-colors cursor-pointer"
            onClick={toggleMute}
            title="Mute (M)"
          >
            {muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>

          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => onVolInput(Number(e.target.value))}
            className="w-20 accent-[var(--accent)] cursor-pointer"
            title="Volume"
          />

          {!isCatchup && !loading && !error && (
            <button
              onClick={goLiveEdge}
              disabled={atLive}
              title="Back to live edge"
              className={`ml-2 px-2 h-6 rounded text-[11px] font-mono font-semibold tracking-wider flex items-center gap-1.5 ${
                atLive
                  ? "text-white cursor-default"
                  : "bg-white/20 text-white hover:bg-white/30 cursor-pointer"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  atLive ? "bg-red-500" : "bg-white/60"
                }`}
              />
              {atLive ? "LIVE" : `−${Math.round(lag)}s · Go live`}
            </button>
          )}

          <div className="ml-auto flex items-center gap-1">
            {(audioLangs.length > 1 || qualities.length > 1) && (
              <div className="relative">
                <button
                  className="w-9 h-9 grid place-items-center rounded hover:bg-white/15 transition-colors cursor-pointer"
                  onClick={() => setMenu((m) => !m)}
                  title="Audio & quality"
                >
                  <Settings size={17} />
                </button>
                {menu && (
                  <div className="absolute bottom-11 right-0 w-48 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] p-2 shadow-[var(--shadow-lg)]">
                    {audioLangs.length > 1 && (
                      <div className="mb-2">
                        <div className="text-[11px] font-medium text-[var(--subtle)] px-2 py-1">
                          Audio
                        </div>
                        {audioLangs.map((l) => (
                          <button
                            key={l}
                            onClick={() => pickLang(l)}
                            className={`block w-full text-left px-2 py-1.5 rounded text-xs transition-colors ${
                              curLang === l
                                ? "text-[var(--accent)] font-semibold"
                                : "hover:bg-[var(--surface-hover)]"
                            }`}
                          >
                            {l}
                          </button>
                        ))}
                      </div>
                    )}
                    {qualities.length > 1 && (
                      <div>
                        <div className="text-[11px] font-medium text-[var(--subtle)] px-2 py-1">
                          Quality
                        </div>
                        {qualities.map((q) => (
                          <button
                            key={String(q.height)}
                            onClick={() => pickQuality(q)}
                            className={`block w-full text-left px-2 py-1.5 rounded text-xs font-mono transition-colors ${
                              curQuality === q.height
                                ? "text-[var(--accent)] font-semibold"
                                : "hover:bg-[var(--surface-hover)]"
                            }`}
                          >
                            {q.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {document.pictureInPictureEnabled && (
              <button
                className="w-9 h-9 grid place-items-center rounded hover:bg-white/15 transition-colors cursor-pointer"
                onClick={togglePip}
                title="Picture-in-picture (P)"
              >
                <PictureInPicture2 size={17} />
              </button>
            )}

            <button
              className="w-9 h-9 grid place-items-center rounded hover:bg-white/15 transition-colors cursor-pointer"
              onClick={toggleFull}
              title="Fullscreen (F)"
            >
              <Maximize size={17} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function fmtDur(s: number): string {
  const t = Math.max(0, Math.floor(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}

function readPrefQuality(): string {
  try {
    return localStorage.getItem("prefQuality") || "auto";
  } catch {
    return "auto";
  }
}

function prefTargetHeight(heights: number[], pref: string): number | null {
  if (pref === "auto" || !heights.length) return null;
  const asc = [...heights].sort((a, b) => a - b);
  if (pref === "low") return asc[0];
  if (pref === "high") return asc[asc.length - 1];
  return asc[Math.floor((asc.length - 1) / 2)];
}
