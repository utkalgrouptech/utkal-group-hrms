
export default function StatCard({
  label,
  value,
  delta,
  icon,
  description,
  accent = "blue",
}) {
  const accents = {
    blue: "bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400",
    green: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400",
    orange: "bg-orange-50 text-orange-600 dark:bg-orange-950/50 dark:text-orange-400",
    purple: "bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400",
  };

  const isPositive = typeof delta === "number" && delta >= 0;

  return (
    <div className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg dark:border-ink-800 dark:bg-ink-900">
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-ink-400">
            {label}
          </p>

          <p className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {value ?? "—"}
          </p>
        </div>

        {icon && (
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              accents[accent] || accents.blue
            } transition-transform duration-300 group-hover:scale-110`}
          >
            {icon}
          </div>
        )}
      </div>

      <div className="mt-4 flex min-h-5 items-center justify-between gap-2">
        {description && (
          <p className="text-xs text-slate-500 dark:text-ink-400">
            {description}
          </p>
        )}

        {typeof delta === "number" && (
          <span
            className={`text-xs font-semibold ${
              isPositive
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-600 dark:text-red-400"
            }`}
          >
            {isPositive ? "▲" : "▼"} {Math.abs(delta)}%
          </span>
        )}
      </div>

      <div
        className={`absolute bottom-0 left-0 h-[3px] w-0 transition-all duration-300 group-hover:w-full ${
          accent === "green"
            ? "bg-emerald-500"
            : accent === "orange"
              ? "bg-orange-500"
              : accent === "purple"
                ? "bg-violet-500"
                : "bg-blue-600"
        }`}
      />
    </div>
  );
}
