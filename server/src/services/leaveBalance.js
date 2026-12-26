import { daysInMonth } from "../utils/dates.js";
import { leaveDaysBetween } from "./leaveDays.js";

const MONTHS = Array.from({ length: 12 }, (_, index) => index);
const monthKey = (year, index) => `${year}-${String(index + 1).padStart(2, "0")}`;

// Days of each leave that fall in one month.
const daysIn = (leaves, month) =>
  leaves.reduce(
    (total, leave) => total + leaveDaysBetween(leave, `${month}-01`, `${month}-${daysInMonth(month)}`),
    0
  );

/**
 * Paid leave of one employee as it stands in `month`.
 *
 * Every month from the joining month to the last month worked earns
 * `policy.leavePerMonth` days, shared by earned, sick and casual leave. With
 * carry-forward, unused days stay available until December; without it they end
 * with the month. Waiting requests count as used, so they cannot be spent twice.
 *
 * @param leaves  the employee's PENDING and APPROVED leave of that year
 */
export const leaveBalance = ({ joined = "", left = "", leaves, month, policy }) => {
  const year = Number(month.slice(0, 4));
  // Leave of an earlier or later service of someone who joined again is not counted.
  const paid = leaves.filter(
    (leave) => leave.type !== "UNPAID" && leave.endDate >= joined && (!left || leave.startDate <= left)
  );
  const approved = paid.filter((leave) => leave.status === "APPROVED");

  const earnedIn = (key) =>
    key >= joined.slice(0, 7) && (!left || key <= left.slice(0, 7)) ? policy.leavePerMonth : 0;

  const current = Number(month.slice(5)) - 1;
  const through = (index) => MONTHS.slice(0, index + 1).map((item) => monthKey(year, item));
  const total = (months, amount) => months.reduce((sum, key) => sum + amount(key), 0);

  const counted = policy.carryForward ? through(current) : [month];
  const earned = total(counted, earnedIn);
  const taken = total(counted, (key) => daysIn(approved, key));
  const waiting = total(counted, (key) => daysIn(paid, key)) - taken;

  // Days already booked for a later month are kept aside for it.
  const available = policy.carryForward
    ? Math.min(
        ...MONTHS.slice(current).map(
          (index) =>
            total(through(index), earnedIn) - total(through(index), (key) => daysIn(paid, key))
        )
      )
    : earned - taken - waiting;

  return { earned, taken, waiting, available };
};

/**
 * Checks a paid leave against the balance.
 * @param others  the employee's other leave that counts, in the same years
 * @returns null, or { month, available } for the first month that is short
 */
export const findLeaveShortage = ({ leave, others, joined, policy }) => {
  if (leave.type === "UNPAID") return null;

  const months = [];
  for (let key = leave.startDate.slice(0, 7); key <= leave.endDate.slice(0, 7); ) {
    months.push(key);
    const [year, number] = key.split("-").map(Number);
    key = number === 12 ? monthKey(year + 1, 0) : monthKey(year, number);
  }

  const short = months.find(
    (month) =>
      leaveBalance({ joined, leaves: [...others, leave], month, policy }).available < 0
  );
  return short
    ? {
        month: short,
        available: Math.max(0, leaveBalance({ joined, leaves: others, month: short, policy }).available),
      }
    : null;
};
