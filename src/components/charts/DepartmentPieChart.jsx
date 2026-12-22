
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from "recharts";

const COLORS = [
  "#1D4ED8",
  "#0F766E",
  "#7C3AED",
  "#D97706",
  "#0891B2",
  "#64748B",
  "#BE123C",
];

export default function DepartmentPieChart({ data = [] }) {
  const chartData = data.filter(
    (item) => Number(item.count) > 0
  );

  return (
    <div className="w-full">
      {chartData.length === 0 ? (
        <div className="flex h-[260px] items-center justify-center rounded-lg bg-slate-50 text-sm text-slate-400 dark:bg-ink-800/50">
          No workforce distribution available
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <PieChart>
            <Pie
              data={chartData}
              dataKey="count"
              nameKey="department"
              cx="50%"
              cy="45%"
              innerRadius={58}
              outerRadius={88}
              paddingAngle={3}
              cornerRadius={4}
              stroke="none"
            >
              {chartData.map((item, index) => (
                <Cell
                  key={`${item.department}-${index}`}
                  fill={COLORS[index % COLORS.length]}
                />
              ))}
            </Pie>

            <Tooltip
              formatter={(value) => [value, "Employees"]}
              contentStyle={{
                backgroundColor: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: "10px",
                padding: "10px 14px",
                fontSize: "12px",
                boxShadow: "0 4px 15px rgba(0,0,0,0.06)",
              }}
            />

            <Legend
              verticalAlign="bottom"
              align="center"
              iconType="circle"
              iconSize={8}
              wrapperStyle={{
                fontSize: "11px",
                paddingTop: "12px",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
