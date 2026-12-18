import { useState } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  Film,
  Globe,
  Heart,
  Music,
  Newspaper,
  Smile,
  Sparkles,
  Star,
  Trophy,
} from "lucide-react";

export function categoryIcon(name: string) {
  const n = name.toLowerCase();
  if (n.includes("news")) return Newspaper;
  if (n.includes("sport")) return Trophy;
  if (n.includes("movie") || n.includes("film")) return Film;
  if (n.includes("music")) return Music;
  if (n.includes("kid")) return Smile;
  if (n.includes("entertain")) return Sparkles;
  if (n.includes("info") || n.includes("educat") || n.includes("knowledge")) return BookOpen;
  if (n.includes("lifestyle") || n.includes("devot") || n.includes("relig")) return Heart;
  return Globe;
}

export function CategoryMenu({
  groups,
  value,
  onChange,
  favKey = "Favorites",
}: {
  groups: string[];
  value: string;
  onChange: (g: string) => void;
  favKey?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        className="btn-secondary btn-sm sm:min-h-[38px] sm:px-4 sm:text-[13.5px] max-w-[140px] sm:max-w-[170px]"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Category"
      >
        <span className="truncate">{value}</span>
        <ChevronDown size={14} className="shrink-0" />
      </button>
      {open && (
        <>
          <div
            className="fixed inset-0 z-20 bg-black/50 md:bg-transparent"
            onClick={() => setOpen(false)}
          />
          <div
            className="z-30 overflow-auto rounded-t-xl md:rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 md:p-1 shadow-[var(--shadow-lg)]
            fixed inset-x-0 bottom-0 w-full max-h-[70vh] pb-6
            md:absolute md:inset-x-auto md:right-0 md:bottom-auto md:mt-1.5 md:w-56 md:max-w-[calc(100vw-2rem)] md:max-h-[60vh] md:pb-1"
          >
            <div className="md:hidden px-2 py-1.5 border-b border-[var(--border)] mb-1 text-xs font-medium text-[var(--subtle)]">
              Category
            </div>
            {groups.map((g) => {
              const Icon = g === favKey ? null : categoryIcon(g);
              const active = value === g;
              return (
                <button
                  key={g}
                  onClick={() => {
                    onChange(g);
                    setOpen(false);
                  }}
                  className="flex items-center gap-2.5 w-full text-left px-3 py-2.5 md:py-2 rounded-md text-sm hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                >
                  {g === favKey ? (
                    <Star size={15} className={active ? "fill-current text-[var(--accent)]" : ""} />
                  ) : (
                    Icon && <Icon size={15} className="shrink-0 text-[var(--muted)]" />
                  )}
                  <span className={`truncate ${active ? "text-[var(--accent)] font-medium" : ""}`}>
                    {g}
                  </span>
                  {active && <Check size={14} className="text-[var(--accent)] ml-auto shrink-0" />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export function useLangFilter(): [Set<string>, (l: string) => void, () => void] {
  const [langs, setLangs] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem("langs") || "[]"));
    } catch {
      return new Set();
    }
  });
  const persist = (s: Set<string>) => {
    setLangs(new Set(s));
    try {
      localStorage.setItem("langs", JSON.stringify([...s]));
    } catch {
      // ignore
    }
  };
  return [
    langs,
    (l) => {
      const s = new Set(langs);
      if (s.has(l)) s.delete(l);
      else s.add(l);
      persist(s);
    },
    () => persist(new Set()),
  ];
}

export function usePrefQuality(): [string, (q: string) => void] {
  const [q, setQ] = useState<string>(() => {
    try {
      return localStorage.getItem("prefQuality") || "auto";
    } catch {
      return "auto";
    }
  });
  return [
    q,
    (v) => {
      setQ(v);
      try {
        localStorage.setItem("prefQuality", v);
      } catch {
        // ignore
      }
    },
  ];
}

const QUALITY_OPTS: [string, string][] = [
  ["auto", "Auto"],
  ["high", "High"],
  ["mid", "Medium"],
  ["low", "Low"],
];

export function QualitySelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = QUALITY_OPTS.find((o) => o[0] === value)?.[1] ?? "Auto";

  return (
    <div className="relative">
      <button
        className="btn-secondary btn-sm sm:min-h-[38px] sm:px-4 sm:text-[13.5px]"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Default video quality for every channel"
      >
        <span>Quality · {label}</span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <>
          <div
            className="fixed inset-0 z-20 bg-black/50 md:bg-transparent"
            onClick={() => setOpen(false)}
          />
          <div
            className="z-30 overflow-auto rounded-t-xl md:rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 md:p-1 shadow-[var(--shadow-lg)]
            fixed inset-x-0 bottom-0 w-full max-h-[70vh] pb-6
            md:absolute md:inset-x-auto md:right-0 md:bottom-auto md:mt-1.5 md:w-44 md:pb-1"
          >
            <div className="md:hidden px-2 py-1.5 border-b border-[var(--border)] mb-1 text-xs font-medium text-[var(--subtle)]">
              Default quality
            </div>
            {QUALITY_OPTS.map(([v, l]) => (
              <button
                key={v}
                onClick={() => {
                  onChange(v);
                  setOpen(false);
                }}
                className="flex items-center justify-between w-full text-left px-3 py-2.5 md:py-1.5 rounded-md text-sm hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                <span className={value === v ? "text-[var(--accent)] font-medium" : ""}>{l}</span>
                {value === v && <Check size={14} className="text-[var(--accent)]" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const ENSURED_LANGUAGES = ["Malayalam", "Tamil", "Telugu"];

export function LanguageMenu({
  available,
  langs,
  onToggle,
  onClear,
}: {
  available: string[];
  langs: Set<string>;
  onToggle: (l: string) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const items = Array.from(new Set([...available, ...ENSURED_LANGUAGES])).sort();
  const label =
    langs.size === 0
      ? ""
      : langs.size <= 2
        ? ` · ${Array.from(langs).sort().join(", ")}`
        : ` · ${langs.size}`;

  return (
    <div className="relative">
      <button
        className="btn-secondary btn-sm sm:min-h-[38px] sm:px-4 sm:text-[13.5px] max-w-[175px] sm:max-w-none"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span className="truncate">Languages{label}</span>
        <ChevronDown size={14} className="shrink-0" />
      </button>
      {open && (
        <>
          <div
            className="fixed inset-0 z-20 bg-black/50 md:bg-transparent"
            onClick={() => setOpen(false)}
          />
          <div
            className="z-30 overflow-auto rounded-t-xl md:rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 shadow-[var(--shadow-lg)]
            fixed inset-x-0 bottom-0 w-full max-h-[70vh] pb-6
            md:absolute md:inset-x-auto md:right-0 md:bottom-auto md:mt-1.5 md:w-80 md:max-w-[calc(100vw-2rem)] md:max-h-96 md:pb-2"
          >
            <div className="flex justify-between items-center px-2 py-1.5 border-b border-[var(--border)] mb-1">
              <span className="text-xs font-medium text-[var(--subtle)]">Show languages</span>
              {langs.size > 0 && (
                <button
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  onClick={onClear}
                >
                  Clear
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1">
              {items.map((l) => {
                const active = langs.has(l);
                return (
                  <button
                    key={l}
                    onClick={() => onToggle(l)}
                    className="flex items-center gap-2 min-w-0 text-left px-2 py-1.5 rounded-md text-sm hover:bg-[var(--surface-hover)] transition-colors"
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
                    <span className="truncate">{l}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
