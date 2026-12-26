import Duty from "../models/Duty.js";
import Holiday from "../models/Holiday.js";
import { addDays, daysInclusive } from "../utils/dates.js";

const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();

const datesBetween = (start, end) =>
  start > end ? [] : Array.from({ length: daysInclusive(start, end) }, (_, index) => addDays(start, index));

// The days a leave uses. Leave saved before days off could be skipped has no
// list of dates and uses every day.
export const leaveDates = (leave) =>
  leave.dates?.length ? leave.dates : datesBetween(leave.startDate, leave.endDate);

export const dayValue = (leave) => (leave.halfDay ? 0.5 : 1);

// Days of a leave that fall between two dates.
export const leaveDaysBetween = (leave, start, end) =>
  leaveDates(leave).filter((date) => start <= date && date <= end).length * dayValue(leave);

/**
 * Tells whether a date is a day off for one person: a planned day off, a
 * holiday, or the weekly off when no duty is planned.
 */
export const dayOffChecker = async ({ employees, start, end, policy }) => {
  const [duties, holidays] = await Promise.all([
    Duty.find({ employee: { $in: employees }, date: { $gte: start, $lte: end } }).lean(),
    Holiday.find({ date: { $gte: start, $lte: end } }).lean(),
  ]);
  const byDay = new Map(duties.map((duty) => [`${duty.employee}|${duty.date}`, duty]));

  const dutyOn = (employee, date) => byDay.get(`${employee}|${date}`);
  const isOff = (employee, company, date) => {
    if (holidays.some((day) => day.date === date && (!day.companies.length || day.companies.includes(company)))) {
      return true;
    }
    const duty = dutyOn(employee, date);
    return duty ? duty.off : policy.weeklyOffDay !== null && weekday(date) === policy.weeklyOffDay;
  };
  return { dutyOn, isOff };
};

// The dates a new leave uses, leaving out days off when the policy says so.
export const datesToCharge = async ({ employee, startDate, endDate, policy }) => {
  const all = datesBetween(startDate, endDate);
  if (policy.leaveCountsOffDays) return all;
  const { isOff } = await dayOffChecker({ employees: [employee._id], start: startDate, end: endDate, policy });
  return all.filter((date) => !isOff(employee._id, employee.employmentDetails.company, date));
};
