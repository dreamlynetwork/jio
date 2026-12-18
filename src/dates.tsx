export interface DayOpt {
  key: number;
  label: string;
  date: Date;
}

export function sameDay(ms: number, date: Date): boolean {
  const a = new Date(ms);
  return (
    a.getFullYear() === date.getFullYear() &&
    a.getMonth() === date.getMonth() &&
    a.getDate() === date.getDate()
  );
}

export function daysFromPrograms(programs: { startMs: number }[]): DayOpt[] {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const today = midnight.getTime();
  const seen = new Map<number, DayOpt>();

  for (const p of programs) {
    const d = new Date(p.startMs);
    d.setHours(0, 0, 0, 0);
    if (d.getTime() > today) continue;
    const key = Math.round((d.getTime() - today) / 86_400_000);
    if (!seen.has(key)) {
      const label =
        key === 0
          ? "Today"
          : key === -1
            ? "Yesterday"
            : d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
      seen.set(key, { key, label, date: d });
    }
  }
  return [...seen.values()].sort((a, b) => b.key - a.key);
}

export function DateTabs({
  days,
  value,
  onChange,
}: {
  days: DayOpt[];
  value: number;
  onChange: (d: number) => void;
}) {
  if (days.length <= 1) return null;
  return (
    <div className="seg-group w-max">
      {days.map((d) => (
        <button
          key={d.key}
          className={`seg-btn ${value === d.key ? "active" : ""}`}
          onClick={() => onChange(d.key)}
        >
          {d.label}
        </button>
      ))}
    </div>
  );
}
