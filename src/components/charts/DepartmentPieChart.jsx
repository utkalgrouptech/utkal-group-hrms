
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from "recharts";
import Icon from "../ui/Icon";

const COLORS = [
  "#3D43D6",
  "#F57D20",
  "#4CAF3F",
  "#A5ACFF",
  "#0891B2",
  "#64748B",
  "#BE123C",
];

// Colour of the nth largest group. Groups folded into "Other" share its colour.
export const sliceColor = (index, total) =>
  COLORS[total > COLORS.length ? Math.min(index, 6) : index];

export default function DepartmentPieChart({ data = [] }) {
  // Largest six groups, with the rest combined so the chart stays readable.
  const sorted = data
    .filter((item) => Number(item.count) > 0)
    .sort((a, b) => b.count - a.count);
  const chartData =
    sorted.length > COLORS.length
      ? [
          ...sorted.slice(0, 6),
          {
            department: "Other",
            count: sorted.slice(6).reduce((sum, item) => sum + item.count, 0),
          },
        ]
      : sorted;

  return (
    <div className="w-full">
      {chartData.length === 0 ? (
        <div className="flex h-[220px] flex-col items-center justify-center gap-3 rounded-lg bg-brand-50/60 px-6 text-center text-sm text-ink-500 dark:bg-ink-800/40 dark:text-ink-300">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-brand-600 shadow-card dark:bg-ink-800 dark:text-brand-300">
            <Icon name="building" size={22} />
          </span>
          Companies appear here once employees are approved.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={200}>
          <PieChart>
            <Pie
              data={chartData}
              dataKey="count"
              nameKey="department"
              cx="50%"
              cy="50%"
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
          </PieChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
