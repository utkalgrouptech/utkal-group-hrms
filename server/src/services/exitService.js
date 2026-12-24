import Employee from "../models/Employee.js";
import Exit, { PAYMENTS, RECOVERIES } from "../models/Exit.js";
import { todayIST } from "../utils/dates.js";

// Noon India time, so the date is the same wherever it is read.
export const endOfService = (day) => new Date(`${day}T12:00:00+05:30`);

// People stay active through their last working day and turn inactive after it.
export const closeDueExits = async () => {
  const due = await Exit.find({
    status: { $in: ["OPEN", "SETTLED"] },
    lastWorkingDay: { $lt: todayIST() },
  }).select("employee lastWorkingDay recordedBy");

  for (const exit of due) {
    await Employee.updateOne(
      { _id: exit.employee, isActive: true },
      {
        isActive: false,
        deactivatedAt: endOfService(exit.lastWorkingDay),
        deactivatedBy: exit.recordedBy,
      }
    );
  }
};

export const settlementTotals = (exit, salaryDue) => {
  const total = (keys) => keys.reduce((sum, key) => sum + (exit[key] || 0), 0);
  const payable = salaryDue + total(PAYMENTS);
  const recovery = total(RECOVERIES);
  return { salaryDue, payable, recovery, netAmount: payable - recovery };
};

// Whole years of service; more than six months counts as another year.
export const serviceYears = (joined, last) => {
  if (!joined || last < joined) return { years: 0, months: 0, rounded: 0 };
  const [y1, m1, d1] = joined.split("-").map(Number);
  const [y2, m2, d2] = last.split("-").map(Number);
  const total = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  const years = Math.floor(total / 12);
  const months = total % 12;
  return { years, months, rounded: years + (months >= 6 ? 1 : 0) };
};
