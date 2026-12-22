
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

export default function AttendanceTrendChart({ data = [] }) {
  const hasData = data.length > 0;

  return (
    <div className="w-full">
      {!hasData ? (
        <div className="flex h-[260px] items-center justify-center rounded-lg bg-brand-50/60 text-sm text-ink-500 dark:bg-ink-800/40 dark:text-ink-300">
          No attendance history available
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <LineChart
            data={data}
            margin={{ top: 15, right: 15, left: -15, bottom: 5 }}
          >
            <CartesianGrid
              strokeDasharray="4 5"
              vertical={false}
              stroke="rgba(110, 119, 147, 0.25)"
            />

            <XAxis
              dataKey="date"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: "#7C85A0" }}
              dy={10}
            />

            <YAxis
              domain={[0, 100]}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: "#7C85A0" }}
              tickFormatter={(value) => `${value}%`}
              ticks={[0, 25, 50, 75, 100]}
            />

            <Tooltip
              formatter={(value) => [
                `${value}%`,
                "Attendance rate",
              ]}
              labelFormatter={(label) => `Date: ${label}`}
              contentStyle={{
                backgroundColor: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: "10px",
                padding: "10px 14px",
                fontSize: "12px",
                boxShadow: "0 4px 15px rgba(0,0,0,0.06)",
              }}
            />

            <Line
              type="monotone"
              dataKey="rate"
              stroke="#3D43D6"
              strokeWidth={3}
              dot={{
                r: 3,
                fill: "#3D43D6",
                strokeWidth: 2,
                stroke: "#FFFFFF",
              }}
              activeDot={{
                r: 6,
                fill: "#3D43D6",
                stroke: "#FFFFFF",
                strokeWidth: 3,
              }}
              connectNulls={false}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
