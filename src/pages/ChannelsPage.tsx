import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Clock, Search, Star } from "lucide-react";
import { api } from "../api";
import {
  cardLanguages,
  feedFor,
  loadChannels,
  readRecent,
  type Card,
} from "../channels";
import { ChannelEmblem } from "../components/ChannelEmblem";
import {
  CategoryMenu,
  categoryIcon,
  LanguageMenu,
  QualitySelect,
  useLangFilter,
  usePrefQuality,
} from "../components/Filters";

const FAV = "Favorites";
const RECENT = "Recent";

export function ChannelsPage() {
  const nav = useNavigate();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [err, setErr] = useState("");
  const [group, setGroup] = useState("All");
  const [q, setQ] = useState("");
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [langs, toggleLang, clearLangs] = useLangFilter();
  const [prefQ, setPrefQ] = usePrefQuality();
  const recent = useMemo(readRecent, []);

  useEffect(() => {
    loadChannels()
      .then((r) => setCards(r.cards))
      .catch((e) => setErr(e.message));
    api
      .favorites()
      .then((r) => {
        const s = new Set(Array.isArray(r?.ids) ? r.ids : []);
        setFavs(s);
      })
      .catch(() => {});
  }, []);

  const toggleFav = async (id: string) => {
    const next = new Set(favs);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setFavs(next);
    try {
      await api.toggleFavorite(id);
    } catch {
      setFavs(favs);
    }
  };

  const groups = useMemo(() => {
    const base = Array.from(new Set((cards ?? []).map((c) => c.group))).sort();
    return [FAV, ...(recent.length ? [RECENT] : []), "All", ...base];
  }, [cards, recent]);

  const groupCounts = useMemo(() => {
    const map = new Map<string, number>();
    if (!cards) return map;
    map.set(FAV, cards.filter((c) => favs.has(c.id)).length);
    map.set(RECENT, recent.filter((id) => cards.some((c) => c.id === id)).length);
    map.set("All", cards.length);
    for (const c of cards) {
      map.set(c.group, (map.get(c.group) ?? 0) + 1);
    }
    return map;
  }, [cards, favs, recent]);

  const languages = useMemo(
    () => Array.from(new Set((cards ?? []).flatMap(cardLanguages))).sort(),
    [cards]
  );

  const filtered = useMemo(() => {
    const ql = q.toLowerCase();
    const inGroup =
      group === RECENT
        ? recent
            .map((id) => (cards ?? []).find((c) => c.id === id))
            .filter((c): c is Card => !!c)
        : (cards ?? []).filter((c) =>
            group === FAV ? favs.has(c.id) : group === "All" || c.group === group
          );
    return inGroup
      .filter((c) => langs.size === 0 || cardLanguages(c).some((l) => langs.has(l)))
      .filter(
        (c) =>
          c.name.toLowerCase().includes(ql) ||
          String(c.channelNumber) === q.trim() ||
          c.group.toLowerCase().includes(ql)
      );
  }, [cards, group, q, favs, langs, recent]);

  if (err) {
    return (
      <div className="p-10 text-center text-[var(--error)]">
        Couldn’t load channels: {err}
      </div>
    );
  }

  if (!cards) {
    return (
      <div className="flex h-full min-h-0">
        <aside className="hidden md:block w-56 shrink-0 border-r border-[var(--border)] p-3 space-y-1.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-9 rounded-md bg-[var(--surface-2)] animate-pulse" />
          ))}
        </aside>
        <section className="flex-1 p-6 grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(164px, 1fr))" }}>
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="h-44 rounded-lg bg-[var(--surface)] border border-[var(--border)] animate-pulse" />
          ))}
        </section>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0">
      {/* Desktop category rail */}
      <aside className="hidden md:flex flex-col w-56 shrink-0 border-r border-[var(--border)] overflow-y-auto py-4 px-3 gap-0.5">
        <div className="px-2.5 pb-2 text-xs font-medium text-[var(--subtle)]">
          Categories
        </div>
        {groups.map((g) => {
          const Icon = g === FAV || g === RECENT ? null : categoryIcon(g);
          const active = group === g;
          const count = groupCounts.get(g) ?? 0;
          return (
            <button
              key={g}
              onClick={() => setGroup(g)}
              className={`flex items-center gap-2.5 w-full text-left px-2.5 py-2 rounded-md text-sm transition-colors cursor-pointer ${
                active
                  ? "bg-[var(--surface-2)] text-[var(--fg)] font-medium"
                  : "text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-hover)]"
              }`}
            >
              {g === FAV ? (
                <Star
                  size={15}
                  className={`shrink-0 ${active ? "fill-current text-[var(--accent)]" : ""}`}
                />
              ) : g === RECENT ? (
                <Clock size={15} className="shrink-0 opacity-80" />
              ) : (
                Icon && <Icon size={15} className="shrink-0 opacity-80" />
              )}
              <span className="truncate flex-1">{g}</span>
              <span className="text-xs font-mono tabular-nums text-[var(--subtle)]">
                {count}
              </span>
            </button>
          );
        })}
      </aside>

      {/* Main channel grid */}
      <section className="flex-1 min-w-0 overflow-y-auto">
        <div className="sticky top-0 z-10 bg-[var(--bg)] border-b border-[var(--border)] px-4 sm:px-6 py-3 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px] max-w-sm">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--subtle)]"
              size={15}
            />
            <input
              className="input pl-9"
              placeholder="Search name or channel number…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="md:hidden">
            <CategoryMenu groups={groups} value={group} onChange={setGroup} favKey={FAV} />
          </div>
          <QualitySelect value={prefQ} onChange={setPrefQ} />
          <LanguageMenu
            available={languages}
            langs={langs}
            onToggle={toggleLang}
            onClear={clearLangs}
          />
          <span className="hidden lg:inline text-xs font-mono tabular-nums text-[var(--subtle)] ml-auto">
            {filtered.length} {filtered.length === 1 ? "channel" : "channels"}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-[var(--muted)]">
              {group === FAV
                ? "No favourite channels yet. Click the star on any channel card to pin it here."
                : "No channels match your current filters."}
            </p>
            {(q || langs.size > 0 || group !== "All") && (
              <button
                className="btn-secondary btn-sm mt-4"
                onClick={() => {
                  setQ("");
                  clearLangs();
                  setGroup("All");
                }}
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div
            className="grid gap-3.5 sm:gap-4 p-4 sm:p-6"
            style={{ gridTemplateColumns: "repeat(auto-fill, minmax(164px, 1fr))" }}
          >
            {filtered.map((c) => {
              const isFav = favs.has(c.id);
              return (
                <div key={c.id} className="relative group">
                  <button
                    onClick={() => nav(`/watch/${feedFor(c)}`)}
                    className="surface-interactive w-full p-4 pt-7 pb-4 flex flex-col items-center justify-between gap-3 aspect-[4/4.3] text-center cursor-pointer"
                  >
                    <ChannelEmblem channel={c} size="md" />
                    <div className="w-full min-w-0">
                      <div className="text-sm font-medium text-[var(--fg)] leading-snug line-clamp-2">
                        {c.name}
                      </div>
                      <div className="mt-1 text-xs text-[var(--subtle)] truncate">
                        {c.group}
                        {c.variants ? (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{c.variants.length} langs</span>
                          </>
                        ) : (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{c.language}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  {c.channelNumber > 0 && (
                    <span className="absolute top-2.5 left-3 text-[11px] font-mono tabular-nums text-[var(--subtle)] pointer-events-none">
                      {c.channelNumber}
                    </span>
                  )}

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFav(c.id);
                    }}
                    title={isFav ? "Remove from favourites" : "Add to favourites"}
                    aria-label={isFav ? `Unfavourite ${c.name}` : `Favourite ${c.name}`}
                    className={`absolute top-2 right-2 p-1.5 rounded-md transition-opacity cursor-pointer ${
                      isFav
                        ? "text-[var(--accent)] opacity-100"
                        : "text-[var(--subtle)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--fg)]"
                    }`}
                  >
                    <Star size={16} className={isFav ? "fill-current" : ""} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
