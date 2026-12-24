import TrendChart from "./TrendChart";

// Attendance rate for each day of a month: [{ date: "05", rate: 92 }]
export default function AttendanceTrendChart({ data = [] }) {
  if (!data.length) {
    return (
      <div className="flex h-[240px] items-center justify-center rounded-lg bg-brand-50/60 text-sm text-ink-500 dark:bg-ink-800/40 dark:text-ink-300">
        No attendance history available
      </div>
    );
  }
  return (
    <TrendChart
      data={data}
      xKey="date"
      yKey="rate"
      name="Attendance"
      formatX={String}
      formatTip={(day) => `Day ${Number(day)}`}
      formatY={(value) => `${value}%`}
      domain={[0, 100]}
      ticks={[0, 25, 50, 75, 100]}
    />
  );
}
