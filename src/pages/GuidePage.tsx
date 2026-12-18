import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { api, type Channel, type EpgProgram } from "../api";
import { cardLanguages, feedFor, loadChannels, type Card } from "../channels";
import { ChannelEmblem } from "../components/ChannelEmblem";
import { CategoryMenu, LanguageMenu, useLangFilter } from "../components/Filters";

const fmt = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function GuidePage() {
  const nav = useNavigate();
  const [channels, setChannels] = useState<Card[] | null>(null);
  const [group, setGroup] = useState("All");
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [langs, toggleLang, clearLangs] = useLangFilter();
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const FAV = "Favorites";
  const PAGE_SIZE = 15;

  useEffect(() => {
    loadChannels()
      .then((r) => setChannels(r.cards))
      .catch(() => setChannels([]));
    api
      .favorites()
      .then((r) => setFavs(new Set(Array.isArray(r?.ids) ? r.ids : [])))
      .catch(() => {});
  }, []);

  const groups = useMemo(
    () => [FAV, "All", ...Array.from(new Set((channels ?? []).map((c) => c.group))).sort()],
    [channels]
  );

  const languages = useMemo(
    () => Array.from(new Set((channels ?? []).flatMap(cardLanguages))).sort(),
    [channels]
  );

  useEffect(() => {
    setPage(0);
  }, [group, langs, q]);

  const filtered = useMemo(
    () =>
      (channels ?? [])
        .filter((c) => langs.size === 0 || cardLanguages(c).some((l) => langs.has(l)))
        .filter((c) =>
          group === FAV ? favs.has(c.id) : group === "All" ? true : c.group === group
        )
        .filter((c) => c.name.toLowerCase().includes(q.toLowerCase())),
    [channels, group, favs, langs, q]
  );

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, pageCount - 1);
  const rows = filtered.slice(curPage * PAGE_SIZE, curPage * PAGE_SIZE + PAGE_SIZE);

  if (!channels) {
    return (
      <div className="max-w-6xl mx-auto p-6 space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-16 rounded-lg bg-[var(--surface)] border border-[var(--border)] animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="max-w-6xl 2xl:max-w-[1440px] mx-auto p-3.5 sm:p-6 2xl:px-8">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3 mb-4">
        <div className="flex items-baseline gap-2.5 shrink-0">
          <h1 className="text-xl font-semibold tracking-tight">TV Guide</h1>
          <span className="text-sm font-mono tabular-nums text-[var(--subtle)]">
            · {filtered.length} {filtered.length === 1 ? "channel" : "channels"}
          </span>
        </div>

        <div className="flex flex-wrap items-center sm:justify-end gap-2 min-w-0 w-full sm:w-auto">
          <div className="relative w-full sm:w-60">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--subtle)]"
              size={15}
            />
            <input
              className="input pl-9"
              placeholder="Search channels…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="md:hidden">
            <CategoryMenu groups={groups} value={group} onChange={setGroup} favKey={FAV} />
          </div>
          <LanguageMenu
            available={languages}
            langs={langs}
            onToggle={toggleLang}
            onClear={clearLangs}
          />
        </div>
      </div>

      <div className="mb-4 overflow-x-auto no-scrollbar hidden md:block">
        <div className="seg-group w-max">
          {groups.map((g) => (
            <button
              key={g}
              className={`seg-btn ${group === g ? "active" : ""}`}
              onClick={() => setGroup(g)}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="p-12 text-center text-sm text-[var(--muted)] border border-[var(--border)] rounded-lg bg-[var(--surface)]">
          {group === FAV ? "No favourite channels yet." : "No channels match your filters."}
        </div>
      ) : (
        <>
          <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-lg bg-[var(--surface)] overflow-hidden">
            {rows.map((c) => (
              <GuideRow
                key={c.id}
                channel={c}
                onPlay={() => nav(`/watch/${feedFor(c)}`)}
              />
            ))}
          </div>
          {pageCount > 1 && (
            <div className="flex items-center justify-center gap-4 mt-5">
              <button
                className="btn-secondary btn-sm"
                disabled={curPage === 0}
                onClick={() => setPage(curPage - 1)}
              >
                ← Previous
              </button>
              <span className="text-sm font-mono tabular-nums text-[var(--muted)]">
                Page {curPage + 1} of {pageCount}
              </span>
              <button
                className="btn-secondary btn-sm"
                disabled={curPage >= pageCount - 1}
                onClick={() => setPage(curPage + 1)}
              >
                Next →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function GuideRow({ channel, onPlay }: { channel: Channel; onPlay: () => void }) {
  const [programs, setPrograms] = useState<EpgProgram[]>([]);

  useEffect(() => {
    let live = true;
    api
      .epg(channel.id)
      .then((r) => {
        if (live) setPrograms(Array.isArray(r?.programs) ? r.programs : []);
      })
      .catch(() => {
        if (live) setPrograms([]);
      });
    return () => {
      live = false;
    };
  }, [channel.id]);

  const t = Date.now();
  const safePrograms = Array.isArray(programs) ? programs : [];
  const now = safePrograms.find((p) => p.startMs <= t && p.stopMs > t) ?? null;
  const next = safePrograms.find((p) => p.startMs > t) ?? null;
  const prog = now ? Math.min(1, Math.max(0, (t - now.startMs) / (now.stopMs - now.startMs))) : 0;

  return (
    <button
      onClick={onPlay}
      className="w-full min-w-0 px-3.5 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 text-left hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
    >
      <div className="flex items-center gap-3 min-w-0 sm:w-40 md:w-44 lg:w-52 shrink-0">
        <ChannelEmblem channel={channel} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-[var(--fg)] truncate">{channel.name}</div>
          <div className="text-xs text-[var(--subtle)] truncate">
            <span className="font-mono tabular-nums">{channel.channelNumber}</span>
            <span aria-hidden="true"> · </span>
            <span>{channel.group}</span>
          </div>
        </div>
      </div>

      <div className="flex-1 min-w-0 w-full">
        {now ? (
          <>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--accent)] shrink-0">
                Now
              </span>
              <span className="text-sm font-medium text-[var(--fg)] truncate">{now.title}</span>
            </div>
            <div className="flex items-center gap-2.5 mt-1.5">
              <div className="h-1 flex-1 rounded-sm bg-[var(--surface-2)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] transition-all"
                  style={{ width: `${prog * 100}%` }}
                />
              </div>
              <span className="text-xs font-mono tabular-nums text-[var(--subtle)] shrink-0">
                {fmt(now.startMs)}–{fmt(now.stopMs)}
              </span>
            </div>
            {next && (
              <div className="md:hidden mt-1.5 text-xs text-[var(--muted)] truncate">
                <span className="font-mono tabular-nums text-[var(--subtle)]">
                  Next · {fmt(next.startMs)}
                </span>{" "}
                {next.title}
              </div>
            )}
          </>
        ) : (
          <span className="text-sm text-[var(--subtle)]">Loading schedule…</span>
        )}
      </div>

      <div className="w-44 lg:w-60 shrink-0 min-w-0 hidden md:block border-l border-[var(--border)] pl-4">
        {next && (
          <>
            <div className="text-xs font-mono tabular-nums text-[var(--subtle)]">
              Next · {fmt(next.startMs)}
            </div>
            <div className="text-sm text-[var(--muted)] truncate">{next.title}</div>
          </>
        )}
      </div>
    </button>
  );
}
