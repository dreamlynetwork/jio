import Hls from "hls.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Captions,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  Search,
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
  const [now, setNow] = useState(() => Date.now());
  const [channelQuery, setChannelQuery] = useState("");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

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
  const activeChannel = useMemo(
    () => chs.all.find((c) => c.id === id) ?? card,
    [chs.all, card, id]
  );
  const name = activeChannel?.name ?? `Channel ${id}`;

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

  const filteredList = useMemo(() => {
    const q = channelQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        String(c.channelNumber) === q ||
        c.group.toLowerCase().includes(q) ||
        c.language.toLowerCase().includes(q)
    );
  }, [list, channelQuery]);

  const open = useCallback(
    (c: Card) => nav(`/watch/${feedFor(c)}`, { replace: true }),
    [nav]
  );

  const zapChannel = useCallback(
    (step: -1 | 1) => {
      if (!list.length) return;
      const i = list.findIndex((c) => c === card);
      const base = i >= 0 ? i : 0;
      open(list[(base + step + list.length) % list.length]);
    },
    [list, card, open]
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
      const inSidebar = Boolean((e.target as HTMLElement | null)?.closest(".watch-sidebar"));
      const isChannelKey = e.key === "ChannelUp" || e.key === "ChannelDown" || e.key === "PageUp" || e.key === "PageDown";
      const step =
        e.key === "ChannelUp" || e.key === "PageUp" || (!inSidebar && e.key === "ArrowUp")
          ? -1
          : e.key === "ChannelDown" || e.key === "PageDown" || (!inSidebar && e.key === "ArrowDown")
            ? 1
            : 0;
      if (step && (isChannelKey || !inSidebar)) {
        e.preventDefault();
        zapChannel(step);
      } else if (/^[0-9]$/.test(e.key)) {
        setDigits((d) => (d + e.key).slice(-4));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [list.length, zapChannel]);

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
    <div className="p-3 sm:p-6 2xl:px-10 max-w-7xl 2xl:max-w-[1600px] mx-auto">
      <div className="flex items-center justify-between gap-3 mb-3 sm:mb-4">
        <button className="btn-ghost btn-sm" onClick={() => nav("/channels")}>
          <ArrowLeft size={15} />
          <span>All channels</span>
        </button>

        {list.length > 1 && (
          <div className="flex items-center gap-1.5">
            <button
              className="btn-secondary btn-sm"
              onClick={() => zapChannel(-1)}
              title="Previous channel (Up)"
            >
              <ChevronLeft size={15} />
              <span>Prev</span>
            </button>
            <button
              className="btn-secondary btn-sm"
              onClick={() => zapChannel(1)}
              title="Next channel (Down)"
            >
              <span>Next</span>
              <ChevronRight size={15} />
            </button>
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-[1fr_360px] 2xl:grid-cols-[1fr_420px] gap-4 sm:gap-6 items-start">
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
                  {activeChannel && <ChannelEmblem channel={activeChannel} size="sm" />}
                  <div className="min-w-0">
                    <h1 className="text-lg font-semibold truncate">
                      {activeChannel?.channelNumber ? (
                        <span className="font-mono tabular-nums text-[var(--subtle)] mr-2">
                          {activeChannel.channelNumber}
                        </span>
                      ) : null}
                      {name}
                    </h1>
                    {catchTitle ? (
                      <p className="text-sm text-[var(--muted)] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--accent)]">
                          Catch-Up
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-full">{catchTitle}</span>
                      </p>
                    ) : current ? (
                      <p className="text-sm text-[var(--muted)] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--error)]">
                          Live
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-full">{current.title}</span>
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

        <aside className="min-w-0 watch-sidebar">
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
            <div className="space-y-2.5">
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--subtle)]"
                />
                <input
                  className="input pl-8 text-sm"
                  placeholder="Filter channels…"
                  value={channelQuery}
                  onChange={(e) => setChannelQuery(e.target.value)}
                />
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-1 divide-y sm:divide-y-0 lg:divide-y sm:gap-px sm:bg-[var(--border)] lg:gap-0 lg:bg-transparent border border-[var(--border)] rounded-lg bg-[var(--surface)] max-h-[55vh] lg:max-h-[62vh] overflow-y-auto">
                {filteredList.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[var(--subtle)] sm:col-span-2 lg:col-span-1 bg-[var(--surface)]">
                    No matching channels.
                  </div>
                ) : (
                  filteredList.map((c) => {
                    const active = c === card;
                    return (
                      <button
                        key={c.id}
                        onClick={() => open(c)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? "bg-[var(--surface-2)]"
                            : "bg-[var(--surface)] hover:bg-[var(--surface-hover)]"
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
                            {c.group} · {c.language}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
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
      <div className="grid sm:grid-cols-2 lg:grid-cols-1 divide-y sm:divide-y-0 lg:divide-y sm:gap-px sm:bg-[var(--border)] lg:gap-0 lg:bg-transparent border border-[var(--border)] rounded-lg bg-[var(--surface)] max-h-[55vh] lg:max-h-[62vh] overflow-y-auto">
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
              } ${isPlaying ? "bg-[var(--surface-2)]" : "bg-[var(--surface)]"}`}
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
  const hideTimer = useRef<number | undefined>(undefined);

  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState("");
  const [isCatchup, setIsCatchup] = useState(false);
  const [paused, setPaused] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem("muted") === "1";
    } catch {
      return false;
    }
  });
  const [volume, setVolume] = useState(() => {
    try {
      const v = Number(localStorage.getItem("vol") ?? 1);
      return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
    } catch {
      return 1;
    }
  });
  const mutedRef = useRef(muted);
  const volumeRef = useRef(volume);
  mutedRef.current = muted;
  volumeRef.current = volume;

  const [controls, setControls] = useState(true);
  const [menu, setMenu] = useState(false);
  const [audioLangs, setAudioLangs] = useState<string[]>([]);
  const [curLang, setCurLang] = useState("");
  const [subtitleLangs, setSubtitleLangs] = useState<string[]>([]);
  const [curSub, setCurSub] = useState(-1);
  const [qualities, setQualities] = useState<QualityOption[]>([]);
  const [curQuality, setCurQuality] = useState<number>(0);
  const [lag, setLag] = useState(0);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);

  const bumpControls = useCallback(() => {
    setControls(true);
    window.clearTimeout(hideTimer.current);
    if (!paused && !menu) {
      hideTimer.current = window.setTimeout(() => setControls(false), 3000);
    }
  }, [paused, menu]);

  useEffect(() => {
    bumpControls();
    return () => window.clearTimeout(hideTimer.current);
  }, [bumpControls]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const video = videoRef.current;
    if (!video) return;

    let cleanNativeListeners = () => {};

    const cleanup = () => {
      cleanNativeListeners();
      hlsRef.current?.destroy();
      hlsRef.current = null;
      video.removeAttribute("src");
      video.load();
    };

    (async () => {
      setLoading(true);
      setBuffering(false);
      setError("");
      setAudioLangs([]);
      setSubtitleLangs([]);
      setCurSub(-1);
      setQualities([]);
      setCurQuality(0);
      setLag(0);
      setPosition(0);
      setDuration(0);

      try {
        const info = await api.playInfo(cid);
        if (cancelled) return;
        setIsCatchup(info.isCatchup);

        if (info.isDrm) {
          setError(
            "DRM-protected MPEG-DASH stream. Open this channel in an external M3U player with ClearKey/Widevine support."
          );
          setLoading(false);
          return;
        }

        const pref = readPrefQuality();

        if (Hls.isSupported()) {
          let networkRetries = 0;
          let mediaRetries = 0;

          const hls = new Hls({
            enableWorker: true,
            lowLatencyMode: !info.isCatchup,
            backBufferLength: 60,
            maxBufferLength: 30,
            manifestLoadingTimeOut: 12000,
            fragLoadingTimeOut: 15000,
          });
          hlsRef.current = hls;
          hls.loadSource(info.url);
          hls.attachMedia(video);

          hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
            if (cancelled) return;
            networkRetries = 0;
            mediaRetries = 0;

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

            if (hls.subtitleTracks.length > 0) {
              setSubtitleLangs(
                hls.subtitleTracks.map((t) => t.name || t.lang || `Subtitles ${t.id + 1}`)
              );
              setCurSub(hls.subtitleTrack);
            }

            video.muted = mutedRef.current;
            video.volume = volumeRef.current;
            video.play().catch(() => {
              video.muted = true;
              setMuted(true);
              video.play().catch(() => {});
            });
            setLoading(false);
          });

          hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
            if (cancelled) return;
            if (hls.audioTracks.length > 1) {
              const langsList = hls.audioTracks.map(
                (t) => t.name || t.lang || `Track ${t.id + 1}`
              );
              setAudioLangs(langsList);
              setCurLang(langsList[hls.audioTrack] ?? langsList[0]);
            }
          });

          hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => {
            if (cancelled) return;
            if (hls.subtitleTracks.length > 0) {
              setSubtitleLangs(
                hls.subtitleTracks.map((t) => t.name || t.lang || `Subtitles ${t.id + 1}`)
              );
              setCurSub(hls.subtitleTrack);
            }
          });

          hls.on(Hls.Events.ERROR, (_evt, data) => {
            if (!data.fatal || cancelled) return;
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries < 2) {
              networkRetries += 1;
              setBuffering(true);
              hls.startLoad();
              return;
            }
            if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries < 2) {
              mediaRetries += 1;
              setBuffering(true);
              hls.recoverMediaError();
              return;
            }
            setBuffering(false);
            setError("Stream unavailable — check network connectivity or upstream server.");
            setLoading(false);
          });
        } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
          const onMeta = () => {
            if (cancelled) return;
            video.muted = mutedRef.current;
            video.volume = volumeRef.current;
            video.play().catch(() => {
              video.muted = true;
              setMuted(true);
              video.play().catch(() => {});
            });
            setLoading(false);
          };
          const onErr = () => {
            if (cancelled) return;
            setError("Stream unavailable — check network connectivity or upstream server.");
            setLoading(false);
          };
          video.addEventListener("loadedmetadata", onMeta);
          video.addEventListener("error", onErr);
          cleanNativeListeners = () => {
            video.removeEventListener("loadedmetadata", onMeta);
            video.removeEventListener("error", onErr);
          };
          video.src = info.url;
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
  }, [cid, attempt]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onPlay = () => setPaused(false);
    const onPause = () => setPaused(true);
    const onWaiting = () => setBuffering(true);
    const onPlaying = () => setBuffering(false);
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
    v.addEventListener("waiting", onWaiting);
    v.addEventListener("stalled", onWaiting);
    v.addEventListener("playing", onPlaying);
    v.addEventListener("canplay", onPlaying);
    v.addEventListener("timeupdate", onTime);
    return () => {
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("waiting", onWaiting);
      v.removeEventListener("stalled", onWaiting);
      v.removeEventListener("playing", onPlaying);
      v.removeEventListener("canplay", onPlaying);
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
      const target = e.target as HTMLElement | null;
      const inControls = Boolean(target?.closest(".player-controls"));
      const isControlButton = Boolean(target?.closest(".player-controls button, .player-controls input"));

      if (e.key === " " || e.key === "MediaPlayPause") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "MediaPlay") {
        const v = videoRef.current;
        if (v && v.paused) v.play().catch(() => {});
      } else if (e.key === "MediaPause") {
        const v = videoRef.current;
        if (v && !v.paused) v.pause();
      } else if (e.key === "m" || e.key === "M") {
        toggleMute();
      } else if (e.key === "f" || e.key === "F") {
        toggleFull();
      } else if (e.key === "p" || e.key === "P") {
        togglePip();
      } else if (e.key === "ArrowLeft" && !isControlButton) {
        const v = videoRef.current;
        if (v) v.currentTime = Math.max(0, v.currentTime - 10);
      } else if (e.key === "ArrowRight" && !isControlButton) {
        const v = videoRef.current;
        if (v) v.currentTime = v.currentTime + 10;
      } else if (inControls && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        const buttons = Array.from(
          boxRef.current?.querySelectorAll<HTMLElement>(".player-controls button:not(:disabled)") ?? []
        );
        const idx = target ? buttons.indexOf(target) : -1;
        if (idx >= 0) {
          e.preventDefault();
          const next = e.key === "ArrowRight" ? Math.min(buttons.length - 1, idx + 1) : Math.max(0, idx - 1);
          buttons[next]?.focus();
        }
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

  const pickSub = (idx: number) => {
    const hls = hlsRef.current;
    if (hls) {
      hls.subtitleTrack = idx;
    }
    setCurSub(idx);
    setMenu(false);
  };

  const atLive = lag < 12;
  const hasSettings =
    audioLangs.length > 1 || qualities.length > 1 || subtitleLangs.length > 0;

  return (
    <div
      ref={boxRef}
      onMouseMove={bumpControls}
      onTouchStart={bumpControls}
      onFocusCapture={bumpControls}
      onClick={() => setMenu(false)}
      className="player-box relative aspect-video w-full rounded-lg overflow-hidden bg-black border border-[var(--border)] select-none"
    >
      <video
        ref={videoRef}
        playsInline
        onClick={(e) => {
          e.stopPropagation();
          if (!controls) {
            bumpControls();
            return;
          }
          togglePlay();
          bumpControls();
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          toggleFull();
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

      {/* Loading / Buffering / Error overlay */}
      {(loading || buffering || error) && (
        <div
          className={`absolute inset-0 grid place-items-center p-6 text-center pointer-events-none ${
            error || loading ? "bg-black/70" : "bg-black/30"
          }`}
        >
          {error ? (
            <div className="max-w-md text-white space-y-3 pointer-events-auto">
              <div className="text-sm font-medium leading-relaxed">{error}</div>
              <button
                className="btn-secondary btn-sm"
                onClick={(e) => {
                  e.stopPropagation();
                  setAttempt((a) => a + 1);
                }}
              >
                <RotateCcw size={13} />
                <span>Retry stream</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-white/90 text-xs font-mono">
              <Loader2 size={16} className="animate-spin" />
              <span>{loading ? "Tuning stream…" : "Buffering…"}</span>
            </div>
          )}
        </div>
      )}

      {/* Bottom controls */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`player-controls absolute inset-x-0 bottom-0 flex flex-col gap-2 p-2.5 sm:p-3 bg-gradient-to-t from-black/85 via-black/45 to-transparent transition-opacity duration-150 ${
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

        <div className="flex items-center gap-1 sm:gap-1.5 text-white">
          <button
            className="w-9 h-9 grid place-items-center rounded hover:bg-white/15 transition-colors cursor-pointer shrink-0"
            onClick={togglePlay}
            title={paused ? "Play (Space)" : "Pause (Space)"}
            aria-label={paused ? "Play" : "Pause"}
          >
            {paused ? <Play size={18} fill="currentColor" /> : <Pause size={18} fill="currentColor" />}
          </button>

          <button
            className="w-9 h-9 grid place-items-center rounded hover:bg-white/15 transition-colors cursor-pointer shrink-0"
            onClick={toggleMute}
            title="Mute (M)"
            aria-label={muted || volume === 0 ? "Unmute" : "Mute"}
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
            className="hidden sm:block w-16 md:w-20 accent-[var(--accent)] cursor-pointer"
            title="Volume"
          />

          {!isCatchup && !loading && !error && (
            <button
              onClick={goLiveEdge}
              disabled={atLive}
              title="Back to live edge"
              className={`ml-1 sm:ml-2 px-2 h-6 rounded text-[11px] font-mono font-semibold tracking-wider flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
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

          <div className="ml-auto flex items-center gap-0.5 sm:gap-1 shrink-0">
            {hasSettings && (
              <div className="relative">
                <button
                  className="w-9 h-9 grid place-items-center rounded hover:bg-white/15 transition-colors cursor-pointer"
                  onClick={() => setMenu((m) => !m)}
                  title="Audio, subtitles & quality"
                  aria-label="Stream settings"
                  aria-expanded={menu}
                >
                  <Settings size={17} />
                </button>
                {menu && (
                  <div className="absolute bottom-11 right-0 w-52 max-w-[calc(100vw-2rem)] max-h-[55vh] overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] p-2 shadow-[var(--shadow-lg)]">
                    {audioLangs.length > 1 && (
                      <div className="mb-2">
                        <div className="text-[11px] font-medium text-[var(--subtle)] px-2 py-1">
                          Audio
                        </div>
                        {audioLangs.map((l) => (
                          <button
                            key={l}
                            onClick={() => pickLang(l)}
                            className={`block w-full text-left px-2 py-1.5 rounded text-xs transition-colors cursor-pointer ${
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
                    {subtitleLangs.length > 0 && (
                      <div className="mb-2">
                        <div className="text-[11px] font-medium text-[var(--subtle)] px-2 py-1 flex items-center gap-1.5">
                          <Captions size={12} />
                          <span>Subtitles</span>
                        </div>
                        <button
                          onClick={() => pickSub(-1)}
                          className={`block w-full text-left px-2 py-1.5 rounded text-xs transition-colors cursor-pointer ${
                            curSub === -1
                              ? "text-[var(--accent)] font-semibold"
                              : "hover:bg-[var(--surface-hover)]"
                          }`}
                        >
                          Off
                        </button>
                        {subtitleLangs.map((s, idx) => (
                          <button
                            key={`${s}-${idx}`}
                            onClick={() => pickSub(idx)}
                            className={`block w-full text-left px-2 py-1.5 rounded text-xs transition-colors cursor-pointer ${
                              curSub === idx
                                ? "text-[var(--accent)] font-semibold"
                                : "hover:bg-[var(--surface-hover)]"
                            }`}
                          >
                            {s}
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
                            className={`block w-full text-left px-2 py-1.5 rounded text-xs font-mono transition-colors cursor-pointer ${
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
              title={isFullscreen ? "Exit fullscreen (F)" : "Fullscreen (F)"}
            >
              {isFullscreen ? <Minimize size={17} /> : <Maximize size={17} />}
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
