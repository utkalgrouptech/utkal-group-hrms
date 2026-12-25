import { useTheme } from "../../context/ThemeContext";

// Blue is always the first series and orange the second. Both pairs were
// checked for contrast and for colour-blind readers on their background.
const LIGHT = { first: "#3D43D6", second: "#EB6A0A", grid: "#E5E9F4", text: "#58617D", ink: "#151A35", surface: "#FFFFFF" };
const DARK = { first: "#7F86F5", second: "#E0701A", grid: "#242B48", text: "#A8B0C8", ink: "#FFFFFF", surface: "#151A35" };

export const useChartColors = () => (useTheme().theme === "dark" ? DARK : LIGHT);

export const axisProps = (colors) => ({
  axisLine: false,
  tickLine: false,
  tick: { fontSize: 11, fill: colors.text },
});

// "12,34,567" is too long for an axis: 12.3 L
export const shortRupees = (value) =>
  value >= 1e7
    ? `₹${+(value / 1e7).toFixed(1)} Cr`
    : value >= 1e5
      ? `₹${+(value / 1e5).toFixed(1)} L`
      : value >= 1e3
        ? `₹${+(value / 1e3).toFixed(1)}K`
        : `₹${value}`;

// [[name, colour], ...]. No colour = an empty dashed square.
export function Legend({ items, className = "mb-2" }) {
  return (
    <ul className={`flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-600 dark:text-ink-200 ${className}`}>
      {items.map(([name, color]) => (
        <li key={name} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 rounded-sm ${color ? "" : "border border-dashed border-ink-300"}`}
            style={{ background: color || undefined }}
          />
          {name}
        </li>
      ))}
    </ul>
  );
}

export function ChartTooltip({ active, payload, label, formatLabel = String, formatValue = String }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="card px-3 py-2 text-xs">
      <p className="mb-1 font-medium text-ink-800 dark:text-ink-100">{formatLabel(label)}</p>
      {payload
        .filter((item) => item.value !== null && item.value !== undefined)
        .map((item) => (
          <p key={item.dataKey} className="flex items-center gap-2 text-ink-600 dark:text-ink-200">
            <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: item.color }} />
            {item.name}
            <span className="ml-auto pl-3 font-semibold text-ink-900 dark:text-white">
              {formatValue(item.value)}
            </span>
          </p>
        ))}
    </div>
  );
}
