import { Link } from "react-router-dom";

// Named amounts from largest to smallest, with the value written at the end.
// A row with noBar is a total of several, so a bar would not compare with the rest.
export default function RankedBars({ rows, format = String, max }) {
  const largest = max || Math.max(1, ...rows.filter((row) => !row.noBar).map((row) => row.value));

  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.key || row.name} className="text-sm">
          <div className="mb-1 flex justify-between gap-3">
            {row.to ? (
              <Link to={row.to} className="truncate text-ink-700 underline-offset-2 hover:underline dark:text-ink-200">
                {row.name}
              </Link>
            ) : (
              <span className="truncate text-ink-700 dark:text-ink-200" title={row.name}>{row.name}</span>
            )}
            <span className="font-semibold text-ink-900 dark:text-white">{format(row.value)}</span>
          </div>
          {!row.noBar && <div className="h-2 rounded-r bg-ink-100 dark:bg-ink-800">
            <div
              className="h-full rounded-r bg-brand-500 dark:bg-brand-400"
              style={{ width: `${row.value > 0 ? Math.max(1.5, (row.value / largest) * 100) : 0}%` }}
            />
          </div>}
        </li>
      ))}
    </ul>
  );
}
