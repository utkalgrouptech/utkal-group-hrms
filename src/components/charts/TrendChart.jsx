import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip, Legend, axisProps, useChartColors } from "./chartTheme";

/**
 * One value over time, or two to compare.
 * @param series  [[key, name], ...] in the order blue, orange
 */
export default function TrendChart({
  data,
  xKey,
  series,
  formatX = String,
  formatTip = formatX,
  formatY = String,
  domain,
  ticks,
  height = 220,
}) {
  const colors = useChartColors();
  const strokes = [colors.first, colors.second];

  return (
    <>
      {series.length > 1 && <Legend items={series.map(([, name], index) => [name, strokes[index]])} />}
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={colors.grid} />
          <XAxis dataKey={xKey} {...axisProps(colors)} tickFormatter={formatX} minTickGap={24} dy={6} />
          <YAxis {...axisProps(colors)} domain={domain} ticks={ticks} tickFormatter={formatY} allowDecimals={false} />
          <Tooltip
            cursor={{ stroke: colors.text, strokeWidth: 1 }}
            content={<ChartTooltip formatLabel={formatTip} formatValue={formatY} />}
          />
          {series.map(([key, name], index) => (
            <Area
              key={key}
              type="linear"
              dataKey={key}
              name={name}
              stroke={strokes[index]}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill={strokes[index]}
              fillOpacity={series.length > 1 ? 0 : 0.1}
              connectNulls
              dot={data.filter((row) => row[key] != null).length === 1 ? { r: 4, fill: strokes[index] } : false}
              activeDot={{ r: 5, fill: strokes[index], stroke: colors.surface, strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </>
  );
}
