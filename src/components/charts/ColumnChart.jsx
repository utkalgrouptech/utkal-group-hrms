import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip, axisProps, useChartColors } from "./chartTheme";

// Square at the bottom, rounded where the value ends. In a stack only the top
// part is rounded, and a small gap separates it from the part below.
const makeColumn = (key, stackedOn) =>
  function Column({ x, y, width, height, fill, payload }) {
    if (!(height > 0)) return null;
    const top = !stackedOn || !payload[stackedOn];
    const gap = stackedOn && payload[stackedOn] ? Math.min(2, height / 2) : 0;
    const r = top ? Math.min(4, height, width / 2) : 0;
    const start = y + gap;
    return (
      <path
        data-series={key}
        fill={fill}
        d={`M${x},${y + height}V${start + r}Q${x},${start} ${x + r},${start}H${x + width - r}Q${x + width},${start} ${x + width},${start + r}V${y + height}Z`}
      />
    );
  };

/**
 * Columns by month for one or two series.
 * @param series  [[key, name], ...] in the order blue, orange
 */
export default function ColumnChart({ data, series, stacked = false, formatX, formatTip = formatX, formatY = String, formatValue = formatY }) {
  const colors = useChartColors();
  const fills = [colors.first, colors.second];

  return (
    <>
      {series.length > 1 && (
        <ul className="mb-2 flex flex-wrap gap-4 text-xs text-ink-600 dark:text-ink-200">
          {series.map(([key, name], index) => (
            <li key={key} className="flex items-center gap-2">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: fills[index] }} />
              {name}
            </li>
          ))}
        </ul>
      )}
      <ResponsiveContainer width="100%" height={series.length > 1 ? 216 : 240}>
        <BarChart data={data} margin={{ top: 10, right: 12, left: -4, bottom: 0 }} barGap={2}>
          <CartesianGrid vertical={false} stroke={colors.grid} />
          <XAxis dataKey="month" {...axisProps(colors)} tickFormatter={formatX} minTickGap={8} dy={6} />
          <YAxis {...axisProps(colors)} tickFormatter={formatY} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: colors.grid, opacity: 0.5 }}
            content={<ChartTooltip formatLabel={formatTip} formatValue={formatValue} />}
          />
          {series.map(([key, name], index) => (
            <Bar
              key={key}
              dataKey={key}
              name={name}
              fill={fills[index]}
              maxBarSize={24}
              stackId={stacked ? "all" : undefined}
              shape={makeColumn(key, stacked && index === 0 ? series[1]?.[0] : "")}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </>
  );
}
