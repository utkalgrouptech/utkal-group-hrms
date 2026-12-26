import Attendance from "../models/Attendance.js";
import Overtime from "../models/Overtime.js";
import { daysInMonth } from "../utils/dates.js";
import { dayOffChecker } from "./leaveDays.js";

const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

// Minutes from one time to another; an earlier end is on the next day.
export const minutesBetween = (start, end) => (minutes(end) - minutes(start) + 1440) % 1440;

// Pay for one hour of overtime.
export const overtimeRate = (salary, month, policy) => {
  if (!salary) return 0;
  const base =
    policy.overtimeBase === "BASIC"
      ? salary.basic
      : salary.basic + (salary.hra || 0) + (salary.otherAllowances || 0);
  const days = policy.overtimeDays || daysInMonth(month);
  return (base / (days * policy.normalHours)) * policy.overtimeRate;
};

export const overtimePay = (records, rate) =>
  records.reduce((sum, record) => sum + Math.round(record.hours * rate), 0);

/**
 * Extra hours of one attendance record, in half hours, or 0.
 * A planned duty sets the normal hours. Without one the company's normal day
 * and break are used. On a day off every hour is extra.
 */
export const extraHours = (record, { duty, off, policy }) => {
  const nothing = { hours: 0, normalHours: 0, dayOff: off };
  if (!["PRESENT", "HALF_DAY"].includes(record.status) || !record.checkIn || !record.checkOut) return nothing;

  const planned = duty && !duty.off ? duty : null;
  const present = minutesBetween(record.checkIn, record.checkOut);
  const rest = planned ? planned.breakMinutes : policy.breakMinutes;
  const worked = present > 300 ? present - rest : present;
  const normal = planned
    ? minutesBetween(planned.startTime, planned.endTime) - planned.breakMinutes
    : policy.normalHours * 60;

  const extra = worked - (off ? 0 : normal);
  return {
    hours: extra >= policy.overtimeFrom ? Math.min(16, Math.floor(extra / 30) / 2) : 0,
    normalHours: off ? 0 : Math.round((normal / 60) * 100) / 100,
    dayOff: off,
  };
};

// What attendance says about each of these records: { record, duty, extra }
export const readAttendance = async (records, policy) => {
  if (!records.length) return [];
  const dates = records.map((record) => record.attendanceDate).sort();
  const { dutyOn, isOff } = await dayOffChecker({
    employees: [...new Set(records.map((record) => String(record.employee)))],
    start: dates[0],
    end: dates.at(-1),
    policy,
  });
  return records.map((record) => {
    const duty = dutyOn(record.employee, record.attendanceDate);
    const off = isOff(record.employee, record.company, record.attendanceDate);
    return { record, duty, extra: extraHours(record, { duty, off, policy }) };
  });
};

// Extra hours in attendance that nobody has entered as overtime yet.
export const findOvertime = async (scope, start, end, policy) => {
  const records = await Attendance.find({
    ...scope,
    attendanceDate: { $gte: start, $lte: end },
    status: { $in: ["PRESENT", "HALF_DAY"] },
    checkIn: { $ne: "" },
    checkOut: { $ne: "" },
  })
    .select("employee employeeId employeeName company clientSite attendanceDate status checkIn checkOut")
    .lean();
  const entered = await Overtime.find({
    employee: { $in: records.map((record) => record.employee) },
    date: { $gte: start, $lte: end },
  })
    .select("employee date")
    .lean();
  const known = new Set(entered.map((item) => `${item.employee}|${item.date}`));

  return (await readAttendance(records, policy))
    .filter(({ record, extra }) => extra.hours && !known.has(`${record.employee}|${record.attendanceDate}`))
    .map(({ record, duty, extra }) => ({
      employee: record.employee,
      employeeId: record.employeeId,
      employeeName: record.employeeName,
      company: record.company,
      clientSite: record.clientSite,
      date: record.attendanceDate,
      checkIn: record.checkIn,
      checkOut: record.checkOut,
      dutyName: duty?.shiftName || "",
      ...extra,
    }));
};
