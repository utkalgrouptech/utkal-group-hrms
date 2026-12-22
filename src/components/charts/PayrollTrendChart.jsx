
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

const formatCurrency = (value) =>
  `₹${Number(value).toLocaleString("en-IN")}`;

export default function PayrollTrendChart({ data = [] }) {
  const hasData = data.length > 0;

  return (
    <div className="w-full">
      {!hasData ? (
        <div className="flex h-[260px] items-center justify-center rounded-lg bg-slate-50 text-sm text-slate-400 dark:bg-ink-800/50">
          No payroll history available
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart
            data={data}
            margin={{ top: 15, right: 15, left: 5, bottom: 5 }}
          >
            <CartesianGrid
              strokeDasharray="4 5"
              vertical={false}
              stroke="#E5E7EB"
            />

            <XAxis
              dataKey="month"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: "#94A3B8" }}
              dy={10}
            />

            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: "#94A3B8" }}
              tickFormatter={(value) =>
                value >= 100000
                  ? `₹${(value / 100000).toFixed(1)}L`
                  : `₹${Math.round(value / 1000)}k`
              }
            />

            <Tooltip
              formatter={(value) => [
                formatCurrency(value),
                "Payroll cost",
              ]}
              labelFormatter={(label) => `Month: ${label}`}
              contentStyle={{
                backgroundColor: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: "10px",
                padding: "10px 14px",
                fontSize: "12px",
                boxShadow: "0 4px 15px rgba(0,0,0,0.06)",
              }}
            />

            <Bar
              dataKey="cost"
              name="Payroll cost"
              fill="#2563EB"
              radius={[6, 6, 0, 0]}
              maxBarSize={42}
            />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
