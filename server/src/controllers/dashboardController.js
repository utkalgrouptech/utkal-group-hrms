// All numbers and charts of the dashboard in one request.
import Attendance from "../models/Attendance.js";
import Employee from "../models/Employee.js";
import Exit from "../models/Exit.js";
import Leave from "../models/Leave.js";
import Holiday from "../models/Holiday.js";
import Payslip from "../models/Payslip.js";
import Task from "../models/Task.js";
import {
  STATUSES,
  attendanceByDay,
  attendanceByMonth,
  attendanceRate,
  leaveDaysBetween,
  leavingDate,
  monthEnd,
  recentMonths,
  statusCounts,
} from "../services/analytics.js";
import { handle } from "../utils/http.js";
import { addDays, joiningDate, todayIST } from "../utils/dates.js";
import { isHQ, siteFilter, toEmployeeFilter } from "../utils/scope.js";

const ranking = (items, key) => {
  const counts = new Map();
  items.forEach((item) => {
    const name = key(item) || "Not set";
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
};

// The next time a day such as a birthday comes round, on or after today.
const nextYearly = (day, today) => {
  const thisYear = `${today.slice(0, 4)}${day.slice(4)}`;
  return thisYear >= today ? thisYear : `${Number(today.slice(0, 4)) + 1}${day.slice(4)}`;
};

const upcomingEvents = (active, today) => {
  const soon = addDays(today, 14);
  const events = [];

  for (const employee of active) {
    const base = { name: employee.personalDetails?.name, employeeId: employee.employeeId };
    const born = employee.personalDetails?.dob;
    if (born) {
      const date = nextYearly(new Date(born).toISOString().slice(0, 10), today);
      if (date <= soon) events.push({ ...base, type: "BIRTHDAY", date });
    }
    const joined = joiningDate(employee);
    if (joined && joined < today) {
      const date = nextYearly(joined, today);
      const years = Number(date.slice(0, 4)) - Number(joined.slice(0, 4));
      if (date <= soon && years > 0) events.push({ ...base, type: "ANNIVERSARY", date, years });
    }
    for (const { documentType, validUpto } of employee.otherDetails?.identityDocuments || []) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(validUpto || "") && validUpto <= addDays(today, 60)) {
        events.push({ ...base, type: "EXPIRY", date: validUpto, document: documentType });
      }
    }
  }
  return events.sort((a, b) => a.date.localeCompare(b.date));
};

export const getDashboard = handle(async (req, res) => {
  const scope = siteFilter(req.admin, { company: req.query.company });
  const hq = isHQ(req.admin);
  const today = todayIST();
  const thisMonth = today.slice(0, 7);
  const year = recentMonths(today, 12);
  const halfYear = year.slice(-6);
  const period = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  const soon = addDays(today, 13);
  // Monday to Sunday of this week
  const weekEnd = addDays(today, (7 - new Date(`${today}T00:00:00Z`).getUTCDay()) % 7);

  const [everyone, attendance, siteRows, leaves, payroll, pendingLeaves, openExits, statuses, months, siteDays, draftPayslips, tasks, holidays, approvedThisMonth] =
    await Promise.all([
      Employee.find({ ...toEmployeeFilter(scope), status: "APPROVED" })
        .select(
          "employeeId personalDetails.name personalDetails.dob personalDetails.dateOfJoining employmentDetails otherDetails.identityDocuments isActive deactivatedAt"
        )
        .lean(),
      attendanceByDay(scope, addDays(today, 1 - period), today),
      Attendance.aggregate([
        { $match: { ...scope, attendanceDate: { $gte: `${thisMonth}-01`, $lte: today } } },
        { $group: { _id: { company: "$company", site: "$clientSite" }, ...statusCounts } },
      ]),
      Leave.find({
        ...scope,
        status: { $in: ["APPROVED", "PENDING"] },
        startDate: { $lte: [monthEnd(thisMonth), soon].sort()[1] },
        endDate: { $gte: `${halfYear[0]}-01` },
      }).select("employeeName employeeId type status startDate endDate").sort({ startDate: 1 }).lean(),
      hq
        ? Payslip.aggregate([
            { $match: { ...scope, month: { $in: halfYear } } },
            {
              $group: {
                _id: { month: "$month", draft: { $eq: ["$status", "DRAFT"] } },
                net: { $sum: "$netPay" },
                people: { $sum: 1 },
              },
            },
          ])
        : [],
      Leave.countDocuments({ ...scope, status: "PENDING" }),
      hq ? Exit.countDocuments({ ...scope, status: { $in: ["OPEN", "SETTLED"] } }) : 0,
      Employee.aggregate([
        { $match: { ...toEmployeeFilter(scope), isActive: true } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      attendanceByMonth(scope, halfYear),
      hq
        ? Attendance.aggregate([
            { $match: { ...scope, attendanceDate: { $gte: addDays(today, -13), $lte: today } } },
            {
              $group: {
                _id: { company: "$company", site: "$clientSite", date: "$attendanceDate" },
                ...statusCounts,
              },
            },
          ])
        : [],
      hq ? Payslip.countDocuments({ ...scope, status: "DRAFT", month: { $lt: thisMonth } }) : 0,
      hq
        ? []
        : Task.find({ ...scope, status: { $ne: "DONE" } })
            .select("title employeeName employeeId dueDate")
            .sort({ dueDate: 1 })
            .lean(),
      Holiday.find({ date: { $gte: today, $lte: addDays(today, 14) } }).lean(),
      Employee.countDocuments({
        ...toEmployeeFilter(scope),
        status: "APPROVED",
        approvalDate: { $gte: new Date(`${thisMonth}-01T00:00:00+05:30`) },
      }),
    ]);

  const active = everyone.filter((employee) => employee.isActive);
  const service = everyone.map((employee) => ({
    joined: joiningDate(employee),
    left: leavingDate(employee),
  }));

  // Today's attendance counts only people who are active now.
  const todayRecords = await Attendance.find({
    employee: { $in: active.map((employee) => employee._id) },
    attendanceDate: today,
  }).select("employee status").lean();
  const todaySummary = Object.fromEntries(
    STATUSES.map((status) => [status, todayRecords.filter((record) => record.status === status).length])
  );
  const expected = active.filter((employee) => joiningDate(employee) <= today).length;

  const workforce = year.map((month) => {
    const end = month === thisMonth ? today : monthEnd(month);
    return {
      month,
      headcount: service.filter(({ joined, left }) => joined <= end && (!left || left > end)).length,
      joined: service.filter(({ joined }) => joined.slice(0, 7) === month && joined <= today).length,
      left: service.filter(({ left }) => left.slice(0, 7) === month).length,
    };
  });

  const approvedLeave = leaves.filter((leave) => leave.status === "APPROVED");
  const leaveDays = halfYear.map((month) => {
    const total = (list) =>
      list.reduce((sum, leave) => sum + leaveDaysBetween(leave, `${month}-01`, monthEnd(month)), 0);
    return {
      month,
      paid: total(approvedLeave.filter((leave) => leave.type !== "UNPAID")),
      unpaid: total(approvedLeave.filter((leave) => leave.type === "UNPAID")),
    };
  });

  const paySum = (month, draft) =>
    payroll.find(({ _id }) => _id.month === month && _id.draft === draft)?.net || 0;
  // Attendance of each site on each of the last 14 days
  const heat = new Map();
  for (const { _id, ...counts } of siteDays) {
    const key = `${_id.company}|${_id.site}`;
    const site = heat.get(key) || { company: _id.company, name: _id.site, rates: {} };
    site.rates[_id.date] = attendanceRate(counts);
    heat.set(key, site);
  }

  res.json({
    success: true,
    today,
    totals: {
      employees: active.length,
      pendingAttendance: Math.max(0, expected - todayRecords.length),
      attendanceRate: months.at(-1).rate,
      joinedThisMonth: workforce.at(-1).joined,
      leftThisMonth: workforce.at(-1).left,
      pendingLeaves,
      openExits,
      draftPayslips,
      approvedThisMonth,
    },
    attendanceMonths: months.map(({ month, rate }) => ({ month, rate })),
    siteHeat: hq
      ? {
          days: Array.from({ length: 14 }, (_, index) => addDays(today, index - 13)),
          sites: [...heat.values()].sort((a, b) => a.name.localeCompare(b.name)),
        }
      : null,
    tasks: hq
      ? null
      : {
          overdue: tasks.filter((task) => task.dueDate < today).length,
          oldest: tasks[0]?.dueDate || "",
          week: tasks.filter((task) => task.dueDate <= weekEnd),
        },
    leaveSoon: leaves
      .filter((leave) => leave.endDate >= today && leave.startDate <= soon)
      .map(({ employeeName, employeeId, type, status, startDate, endDate }) => ({
        name: employeeName, employeeId, type, status, startDate, endDate,
      })),
    todaySummary: { total: todayRecords.length, ...todaySummary },
    attendanceTrend: attendance,
    siteAttendance: siteRows
      .map(({ _id, ...row }) => ({ company: _id.company, name: _id.site, rate: attendanceRate(row) }))
      .filter((row) => row.rate !== null)
      .sort((a, b) => a.rate - b.rate || a.name.localeCompare(b.name)),
    workforce,
    leaveDays,
    payroll: hq
      ? halfYear.map((month) => ({ month, final: paySum(month, false), draft: paySum(month, true) }))
      : null,
    companies: hq ? ranking(active, (employee) => employee.employmentDetails?.company) : null,
    sites: hq ? ranking(active, (employee) => employee.employmentDetails?.clientSite?.trim()) : null,
    designations: ranking(active, (employee) => employee.employmentDetails?.designation?.trim()),
    pipeline: Object.fromEntries(statuses.map(({ _id, count }) => [_id, count])),
    onLeaveToday: approvedLeave
      .filter((leave) => leave.startDate <= today && leave.endDate >= today)
      .map(({ employeeName, employeeId, endDate }) => ({ name: employeeName, employeeId, until: endDate })),
    upcoming: [
      ...upcomingEvents(active, today),
      ...holidays
        .filter((day) => !day.companies.length || !scope.company || day.companies.includes(scope.company))
        .map((day) => ({ type: "HOLIDAY", name: day.name, date: day.date })),
    ].sort((a, b) => a.date.localeCompare(b.date)),
  });
});
