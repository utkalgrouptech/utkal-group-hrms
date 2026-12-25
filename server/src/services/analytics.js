// Sums shared by the dashboard, the reports and the charts on each page.
import Attendance from "../models/Attendance.js";
import Employee from "../models/Employee.js";
import { addDays, daysInMonth, joiningDate, todayIST } from "../utils/dates.js";
import { toEmployeeFilter } from "../utils/scope.js";

export const STATUSES = ["PRESENT", "ABSENT", "HALF_DAY", "LEAVE", "WEEKLY_OFF"];
const LETTERS = { PRESENT: "P", ABSENT: "A", HALF_DAY: "H", LEAVE: "L", WEEKLY_OFF: "W" };

export const statusCounts = Object.fromEntries(
  STATUSES.map((status) => [status, { $sum: { $cond: [{ $eq: ["$status", status] }, 1, 0] } }])
);
export const noCounts = () => Object.fromEntries(STATUSES.map((status) => [status, 0]));

// Share of working days attended. Half days count as half; weekly offs are not
// working days. Null when there were no working days.
export const attendanceRate = (row) => {
  const working = row.PRESENT + row.HALF_DAY + row.ABSENT + row.LEAVE;
  return working ? Math.round(((row.PRESENT + row.HALF_DAY / 2) / working) * 100) : null;
};

// The `size` months up to the one given (YYYY-MM or a date), oldest first.
export const recentMonths = (until, size) => {
  const [year, month] = until.split("-").map(Number);
  return Array.from({ length: size }, (_, index) =>
    new Date(Date.UTC(year, month - size + index, 1)).toISOString().slice(0, 7)
  );
};

export const monthEnd = (month) => `${month}-${daysInMonth(month)}`;

export const indiaDay = (date) =>
  new Date(date).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

// The last day worked, or "" for someone who is still here.
export const leavingDate = (employee) =>
  employee.isActive || !employee.deactivatedAt ? "" : indiaDay(employee.deactivatedAt);

// Days of a leave that fall between two dates.
export const leaveDaysBetween = (leave, start, end) => {
  const from = leave.startDate > start ? leave.startDate : start;
  const to = leave.endDate < end ? leave.endDate : end;
  return from <= to ? Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1 : 0;
};

// Attendance totals for each month: [{ month, rate, PRESENT, ... }]
export const attendanceByMonth = async (scope, months) => {
  const rows = await Attendance.aggregate([
    { $match: { ...scope, attendanceDate: { $gte: `${months[0]}-01`, $lte: monthEnd(months.at(-1)) } } },
    { $group: { _id: { $substrBytes: ["$attendanceDate", 0, 7] }, ...statusCounts } },
  ]);
  return months.map((month) => {
    const { _id, ...counts } = rows.find((row) => row._id === month) || noCounts();
    return { month, rate: attendanceRate(counts), ...counts };
  });
};

// Attendance totals for each day that has any: [{ date, rate, PRESENT, ... }]
export const attendanceByDay = async (scope, start, end) => {
  const rows = await Attendance.aggregate([
    { $match: { ...scope, attendanceDate: { $gte: start, $lte: end } } },
    { $group: { _id: "$attendanceDate", ...statusCounts } },
    { $sort: { _id: 1 } },
  ]);
  return rows.map(({ _id, ...counts }) => ({ date: _id, rate: attendanceRate(counts), ...counts }));
};

/**
 * One row per person with a letter for every day of the month: P, A, H, L, W,
 * "?" for a day that should have been marked and was not, and "" for a day
 * that does not count (before joining, after leaving, in the future, or at
 * another site).
 */
export const monthRegister = async (scope, month) => {
  const start = `${month}-01`;
  const last = monthEnd(month);
  const today = todayIST();
  const end = last < today ? last : today;

  const records = await Attendance.find({ ...scope, attendanceDate: { $gte: start, $lte: last } })
    .select("employee attendanceDate status")
    .lean();
  const workedHere = new Set(records.map((record) => String(record.employee)));

  const people = await Employee.find({
    status: "APPROVED",
    $or: [
      { _id: { $in: [...workedHere] } },
      {
        ...toEmployeeFilter(scope),
        $or: [{ isActive: true }, { deactivatedAt: { $gte: new Date(`${start}T00:00:00+05:30`) } }],
      },
    ],
  })
    .select("employeeId personalDetails.name personalDetails.dateOfJoining employmentDetails isActive deactivatedAt")
    .lean();

  // Someone who moved is marked at the other site on some days.
  const elsewhere = scope.company
    ? await Attendance.find({
        employee: { $in: people.map((person) => person._id) },
        attendanceDate: { $gte: start, $lte: last },
      })
        .select("employee attendanceDate")
        .lean()
    : [];
  const key = (record) => `${record.employee}|${record.attendanceDate}`;
  const letters = new Map(elsewhere.map((record) => [key(record), ""]));
  records.forEach((record) => letters.set(key(record), LETTERS[record.status]));

  const size = daysInMonth(month);
  return people
    .map((person) => {
      const job = person.employmentDetails || {};
      const belongsHere =
        (!scope.company || job.company === scope.company) &&
        (!scope.clientSite || job.clientSite === scope.clientSite);
      const joined = joiningDate(person);
      const left = leavingDate(person);

      const days = Array.from({ length: size }, (_, index) => {
        const date = addDays(start, index);
        const saved = letters.get(`${person._id}|${date}`);
        if (saved !== undefined) return saved;
        const expected = belongsHere && date <= end && date >= joined && (!left || date <= left);
        return expected ? "?" : "";
      });
      const count = (letter) => days.filter((day) => day === letter).length;
      const totals = Object.fromEntries(STATUSES.map((status) => [status, count(LETTERS[status])]));

      return {
        employee: person._id,
        employeeId: person.employeeId,
        employeeName: person.personalDetails?.name || "Unknown",
        company: job.company,
        clientSite: job.clientSite,
        days,
        ...totals,
        marked: STATUSES.reduce((sum, status) => sum + totals[status], 0),
        unmarked: count("?"),
        rate: attendanceRate(totals),
      };
    })
    .sort((a, b) => a.employeeName.localeCompare(b.employeeName));
};
