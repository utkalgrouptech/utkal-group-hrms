import { addDays, daysBetween, shortDay, todayStr } from "../utils/format";
import Panel from "./ui/Panel";

const weekday = (date) => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short" });

// Two weeks of leave: solid is approved, dashed is waiting for approval.
export default function LeaveTimeline({ start, end, away, typeName }) {
  const size = daysBetween(start, end) + 1;
  const days = Array.from({ length: size }, (_, index) => addDays(start, index));
  const today = todayStr();

  // One row for each person, even with two leaves in these weeks
  const people = new Map();
  away.forEach((leave) => {
    const key = String(leave.employee);
    if (!people.has(key)) people.set(key, []);
    people.get(key).push(leave);
  });

  const columns = { gridTemplateColumns: `minmax(120px, 170px) repeat(${size}, minmax(38px, 1fr))` };

  return (
    <Panel title="Who is away" subtitle="Next 2 weeks">
      {!away.length ? (
        <p className="rounded-lg bg-brand-50/60 px-6 py-8 text-center text-sm text-ink-500 dark:bg-ink-800/40 dark:text-ink-300">
          Nobody has leave in the next 2 weeks.
        </p>
      ) : (
        <>
          <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Leave in the next 2 weeks">
            <div className="min-w-[680px] space-y-1.5">
              <div className="grid" style={columns} aria-hidden="true">
                <span className="sticky left-0 bg-white dark:bg-ink-900" />
                {days.map((day) => (
                  <span
                    key={day}
                    className={`text-center text-[11px] leading-[15px] ${
                      day === today ? "font-bold text-brand-700 dark:text-white" : "text-ink-500 dark:text-ink-300"
                    }`}
                  >
                    {weekday(day)}
                    <br />
                    {Number(day.slice(8))}
                  </span>
                ))}
              </div>
              <ul className="space-y-1.5">
                {[...people.values()].map((leaves) => (
                  <li key={leaves[0].employee} className="grid min-h-8 items-center" style={columns}>
                    <span
                      className="sticky left-0 z-10 row-start-1 truncate bg-white pr-2 text-[13px] font-medium text-ink-900 dark:bg-ink-900 dark:text-white"
                      title={`${leaves[0].employeeName}, ${leaves[0].clientSite}`}
                    >
                      {leaves[0].employeeName}
                    </span>
                    {leaves.map((leave) => {
                      const from = Math.max(0, daysBetween(start, leave.startDate));
                      const to = Math.min(size - 1, daysBetween(start, leave.endDate));
                      const waiting = leave.status === "PENDING";
                      const type = typeName(leave.type);
                      const dates =
                        leave.startDate === leave.endDate
                          ? shortDay(leave.startDate)
                          : `${shortDay(leave.startDate)} to ${shortDay(leave.endDate)}`;
                      return (
                        <span
                          key={leave._id}
                          title={`${leave.employeeName}: ${type}, ${dates}, ${waiting ? "waiting for approval" : "approved"}`}
                          className={`row-start-1 mx-px flex h-8 items-center justify-center overflow-hidden rounded-[7px] text-[11px] font-semibold ${
                            waiting
                              ? "border-2 border-dashed border-brand-500 text-brand-700 dark:border-brand-400 dark:text-brand-200"
                              : "bg-brand-500 text-white"
                          }`}
                          style={{ gridColumn: `${from + 2} / ${to + 3}` }}
                        >
                          <span className="truncate px-0.5">{type}</span>
                          <span className="sr-only">
                            , {dates}, {waiting ? "waiting for approval" : "approved"}
                          </span>
                        </span>
                      );
                    })}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <ul className="mt-4 flex flex-wrap gap-4 text-xs text-ink-600 dark:text-ink-300">
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-brand-500" aria-hidden="true" /> Approved
            </li>
            <li className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-[3px] border-2 border-dashed border-brand-500 dark:border-brand-400" aria-hidden="true" /> Waiting for approval
            </li>
          </ul>
        </>
      )}
    </Panel>
  );
}
