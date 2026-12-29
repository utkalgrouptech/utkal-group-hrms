import { ATTENDANCE, UNMARKED } from "../data/attendance";

// How many people have each status, as one bar and the numbers below it.
export default function StatusStrip({ counts, unmarked }) {
  const items = [
    ...Object.entries(ATTENDANCE).map(([key, status]) => ({ ...status, count: counts[key] || 0 })),
    { ...UNMARKED, count: unmarked },
  ];
  const total = items.reduce((sum, item) => sum + item.count, 0);

  return (
    <div>
      <div className="flex h-3.5 gap-0.5 overflow-hidden rounded-lg bg-ink-100 dark:bg-ink-800" aria-hidden="true">
        {items.map((item) =>
          item.count > 0 ? (
            <div key={item.label} className={item.label === UNMARKED.label ? "dark:opacity-30" : ""} style={{ width: `${(item.count / total) * 100}%`, background: item.color }} />
          ) : null
        )}
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(140px,1fr))]">
        {items.map((item) => (
          <div key={item.label} className="flex flex-col-reverse justify-end">
            <dt className="flex items-center gap-1.5 text-xs text-ink-600 dark:text-ink-300">
              <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-sm ${item.label === UNMARKED.label ? "dark:opacity-30" : ""}`} style={{ background: item.color }} />
              {item.label}
            </dt>
            <dd className="font-display text-xl font-bold text-ink-900 dark:text-white">{item.count}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
