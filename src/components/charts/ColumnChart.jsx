import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip, Legend, axisProps, useChartColors } from "./chartTheme";

// Square at the bottom, rounded where the value ends. In a stack only the top
// part is rounded, and a small gap separates it from the part below.
const makeColumn = (key, stackedOn, highlight) =>
  function Column({ x, y, width, height, fill, payload }) {
    if (!(height > 0)) return null;
    const top = !stackedOn || !payload[stackedOn];
    const gap = stackedOn && payload[stackedOn] ? Math.min(2, height / 2) : 0;
    const r = top ? Math.min(4, height, width / 2) : 0;
    const start = y + gap;
    return (
      <path
        data-series={key}
        fill={highlight?.test(payload) ? highlight.color : fill}
        d={`M${x},${y + height}V${start + r}Q${x},${start} ${x + r},${start}H${x + width - r}Q${x + width},${start} ${x + width},${start + r}V${y + height}Z`}
      />
    );
  };

/**
 * Columns for one or two series.
 * @param series     [[key, name], ...] in the order blue, orange
 * @param labels     writes each value above its column (one series only)
 * @param highlight  { test: (row) => boolean, name, restName } paints those columns orange
 */
export default function ColumnChart({
  data,
  series,
  xKey = "month",
  stacked = false,
  labels = false,
  highlight,
  height = 200,
  domain,
  ticks,
  formatX = String,
  formatTip = formatX,
  formatY = String,
  formatValue = formatY,
}) {
  const colors = useChartColors();
  const fills = [colors.first, colors.second];
  const legend = highlight
    ? [[highlight.restName, colors.first], [highlight.name, colors.second]]
    : series.map(([, name], index) => [name, fills[index]]);

  return (
    <>
      {legend.length > 1 && <Legend items={legend} />}
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: labels ? 20 : 10, right: 4, left: -8, bottom: 0 }} barGap={2}>
          <CartesianGrid vertical={false} stroke={colors.grid} />
          <XAxis dataKey={xKey} {...axisProps(colors)} tickFormatter={formatX} interval="preserveStartEnd" minTickGap={2} dy={6} />
          <YAxis {...axisProps(colors)} domain={domain} ticks={ticks} tickFormatter={formatY} allowDecimals={false} width={52} />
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
              maxBarSize={series.length > 1 && !stacked ? 20 : 30}
              stackId={stacked ? "all" : undefined}
              shape={makeColumn(
                key,
                stacked && index === 0 ? series[1]?.[0] : "",
                highlight && { test: highlight.test, color: colors.second }
              )}
              isAnimationActive={false}
            >
              {labels && (
                <LabelList
                  dataKey={key}
                  position="top"
                  offset={5}
                  formatter={(value) => (value ? formatValue(value).replaceAll(" ", "\u00a0") : "")}
                  fill={colors.ink}
                  fontSize={11}
                  fontWeight={600}
                />
              )}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </>
  );
}
