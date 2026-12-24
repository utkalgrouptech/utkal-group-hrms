import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip, axisProps, useChartColors } from "./chartTheme";

// One value over time.
export default function TrendChart({ data, xKey, yKey, name, formatX, formatTip = formatX, formatY = String, domain, ticks }) {
  const colors = useChartColors();

  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={colors.grid} />
        <XAxis dataKey={xKey} {...axisProps(colors)} tickFormatter={formatX} minTickGap={24} dy={6} />
        <YAxis {...axisProps(colors)} domain={domain} ticks={ticks} tickFormatter={formatY} allowDecimals={false} />
        <Tooltip
          cursor={{ stroke: colors.text, strokeWidth: 1 }}
          content={<ChartTooltip formatLabel={formatTip} formatValue={formatY} />}
        />
        <Area
          type="linear"
          dataKey={yKey}
          name={name}
          stroke={colors.first}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill={colors.first}
          fillOpacity={0.1}
          connectNulls
          dot={data.length === 1 ? { r: 4, fill: colors.first } : false}
          activeDot={{ r: 5, fill: colors.first, stroke: colors.surface, strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
