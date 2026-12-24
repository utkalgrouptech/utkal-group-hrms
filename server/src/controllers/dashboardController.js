// All numbers and charts of the dashboard in one request.
import Attendance from "../models/Attendance.js";
import Employee from "../models/Employee.js";
import Exit from "../models/Exit.js";
import Leave from "../models/Leave.js";
import Payslip from "../models/Payslip.js";
import { handle } from "../utils/http.js";
import { addDays, daysInclusive, daysInMonth, joiningDate, todayIST } from "../utils/dates.js";
import { isHQ, siteFilter, toEmployeeFilter } from "../utils/scope.js";

const STATUSES = ["PRESENT", "ABSENT", "HALF_DAY", "LEAVE", "WEEKLY_OFF"];

// The last `size` months, oldest first, as YYYY-MM.
const recentMonths = (today, size) => {
  const [year, month] = today.split("-").map(Number);
  return Array.from({ length: size }, (_, index) =>
    new Date(Date.UTC(year, month - size + index, 1)).toISOString().slice(0, 7)
  );
};

const statusCounts = Object.fromEntries(
  STATUSES.map((status) => [status, { $sum: { $cond: [{ $eq: ["$status", status] }, 1, 0] } }])
);

// Share of working days attended. Half days count as half; weekly offs are not
// working days. The attendance report uses the same sum.
const attendanceRate = (row) => {
  const working = row.PRESENT + row.HALF_DAY + row.ABSENT + row.LEAVE;
  return working ? Math.round(((row.PRESENT + row.HALF_DAY / 2) / working) * 100) : null;
};

const ranking = (items, key) => {
  const counts = new Map();
  items.forEach((item) => {
    const name = key(item) || "Not set";
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
};

const indiaDay = (date) =>
  new Date(date).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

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
  const trendStart = addDays(today, -29);

  const [everyone, attendance, siteRows, leaves, payroll, pendingLeaves, openExits, statuses] =
    await Promise.all([
      Employee.find({ ...toEmployeeFilter(scope), status: "APPROVED" })
        .select(
          "employeeId personalDetails.name personalDetails.dob personalDetails.dateOfJoining employmentDetails otherDetails.identityDocuments isActive deactivatedAt"
        )
        .lean(),
      Attendance.aggregate([
        { $match: { ...scope, attendanceDate: { $gte: trendStart, $lte: today } } },
        { $group: { _id: "$attendanceDate", ...statusCounts } },
        { $sort: { _id: 1 } },
      ]),
      Attendance.aggregate([
        { $match: { ...scope, attendanceDate: { $gte: `${thisMonth}-01`, $lte: today } } },
        { $group: { _id: { company: "$company", site: "$clientSite" }, ...statusCounts } },
      ]),
      Leave.find({
        ...scope,
        status: "APPROVED",
        startDate: { $lte: `${thisMonth}-${daysInMonth(thisMonth)}` },
        endDate: { $gte: `${halfYear[0]}-01` },
      }).select("employeeName employeeId type startDate endDate").lean(),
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
    ]);

  const active = everyone.filter((employee) => employee.isActive);
  const service = everyone.map((employee) => ({
    joined: joiningDate(employee),
    left: employee.isActive || !employee.deactivatedAt ? "" : indiaDay(employee.deactivatedAt),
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
    const end = month === thisMonth ? today : `${month}-${daysInMonth(month)}`;
    return {
      month,
      headcount: service.filter(({ joined, left }) => joined <= end && (!left || left > end)).length,
      joined: service.filter(({ joined }) => joined.slice(0, 7) === month && joined <= today).length,
      left: service.filter(({ left }) => left.slice(0, 7) === month).length,
    };
  });

  const daysWithin = (leave, month) => {
    const last = `${month}-${daysInMonth(month)}`;
    const start = leave.startDate > `${month}-01` ? leave.startDate : `${month}-01`;
    const end = leave.endDate < last ? leave.endDate : last;
    return start <= end ? daysInclusive(start, end) : 0;
  };
  const leaveDays = halfYear.map((month) => {
    const total = (list) => list.reduce((sum, leave) => sum + daysWithin(leave, month), 0);
    return {
      month,
      paid: total(leaves.filter((leave) => leave.type !== "UNPAID")),
      unpaid: total(leaves.filter((leave) => leave.type === "UNPAID")),
    };
  });

  const paySum = (month, draft) =>
    payroll.find(({ _id }) => _id.month === month && _id.draft === draft)?.net || 0;
  const monthTotals = Object.fromEntries(
    STATUSES.map((status) => [status, siteRows.reduce((sum, row) => sum + row[status], 0)])
  );

  res.json({
    success: true,
    today,
    totals: {
      employees: active.length,
      pendingAttendance: Math.max(0, expected - todayRecords.length),
      attendanceRate: attendanceRate(monthTotals),
      joinedThisMonth: workforce.at(-1).joined,
      leftThisMonth: workforce.at(-1).left,
      pendingLeaves,
      openExits,
    },
    todaySummary: { total: todayRecords.length, ...todaySummary },
    attendanceTrend: attendance.map(({ _id, ...row }) => ({
      date: _id,
      rate: attendanceRate(row),
      ...row,
    })),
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
    onLeaveToday: leaves
      .filter((leave) => leave.startDate <= today && leave.endDate >= today)
      .map(({ employeeName, employeeId, endDate }) => ({ name: employeeName, employeeId, until: endDate })),
    upcoming: upcomingEvents(active, today),
  });
});
