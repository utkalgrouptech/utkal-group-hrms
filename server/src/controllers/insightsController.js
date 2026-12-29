// Figures for the cards and charts at the top of each page.
import Admin from "../models/Admin.js";
import Attendance from "../models/Attendance.js";
import Employee from "../models/Employee.js";
import Leave from "../models/Leave.js";
import Deduction from "../models/Deduction.js";
import Overtime from "../models/Overtime.js";
import Payslip from "../models/Payslip.js";
import { getPolicy } from "../models/Policy.js";
import Salary from "../models/Salary.js";
import {
  attendanceByDay,
  attendanceByMonth,
  employedOn,
  indiaDay,
  servicePeriods,
  monthEnd,
  monthRegister,
  recentMonths,
} from "../services/analytics.js";
import { serviceYears } from "../services/exitService.js";
import { leaveBalance } from "../services/leaveBalance.js";
import { leaveDaysBetween } from "../services/leaveDays.js";
import { sitesWithHR, waitsFor } from "../services/leaveRequest.js";
import { HttpError, handle } from "../utils/http.js";
import { addDays, daysInclusive, isValidDate, isValidMonth, joiningDate, todayIST } from "../utils/dates.js";
import { isHQ, siteFilter, toEmployeeFilter } from "../utils/scope.js";

const requireMonth = (month) => {
  if (!isValidMonth(month)) throw new HttpError(400, "Month must be in YYYY-MM format");
  return month;
};

// Counts how many values fall in each group: [["Under 1", (n) => n < 1], ...]
const grouped = (values, groups) =>
  groups.map(([name, fits]) => ({ name, count: values.filter(fits).length }));

const average = (values) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

const countBy = (items, key) => {
  const counts = new Map();
  items.forEach((item) => counts.set(key(item), (counts.get(key(item)) || 0) + 1));
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
};

// Everyone at one site on one day, for the site table of the dashboard.
export const siteDayInsights = handle(async (req, res) => {
  const date = req.query.date;
  if (!isValidDate(date) || date > todayIST()) throw new HttpError(400, "Please choose a valid date up to today");
  const scope = siteFilter(req.admin, req.query);
  if (!scope.company || !scope.clientSite) throw new HttpError(400, "Please choose a company and a site");

  const [records, staff] = await Promise.all([
    Attendance.find({ ...scope, attendanceDate: date })
      .select("employeeId employeeName status halfDayType checkIn checkOut remarks")
      .lean(),
    Employee.find({ ...toEmployeeFilter(scope), status: "APPROVED" })
      .select("employeeId personalDetails.name personalDetails.dateOfJoining employmentDetails isActive deactivatedAt earlierService")
      .lean(),
  ]);
  const marked = new Set(
    (await Attendance.distinct("employee", { employee: { $in: staff.map(({ _id }) => _id) }, attendanceDate: date })).map(String)
  );

  res.json({
    success: true,
    people: [
      ...records.map(({ _id, ...record }) => record),
      ...staff
        .filter((person) => employedOn(person, date) && !marked.has(String(person._id)))
        .map((person) => ({
          employeeId: person.employeeId,
          employeeName: person.personalDetails?.name || "Unknown",
          status: "",
        })),
    ].sort((a, b) => a.employeeName.localeCompare(b.employeeName)),
  });
});

export const employeeInsights = handle(async (req, res) => {
  const scope = toEmployeeFilter(siteFilter(req.admin, req.query));
  const today = todayIST();
  const year = today.slice(0, 4);

  const [everyone, openApplications] = await Promise.all([
    Employee.find({ ...scope, status: "APPROVED" })
      .select("personalDetails.dob personalDetails.dateOfJoining employmentDetails isActive history.type history.date")
      .lean(),
    Employee.countDocuments({ ...scope, isActive: true, status: { $nin: ["APPROVED", "REJECTED"] } }),
  ]);
  const active = everyone.filter((employee) => employee.isActive);

  const months = active
    .map(joiningDate)
    .filter((joined) => joined && joined <= today)
    .map((joined) => {
      const service = serviceYears(joined, today);
      return service.years * 12 + service.months;
    });
  const ages = active
    .filter((employee) => employee.personalDetails?.dob)
    .map((employee) => serviceYears(new Date(employee.personalDetails.dob).toISOString().slice(0, 10), today).years);

  res.json({
    success: true,
    active: active.length,
    openApplications,
    joinedLately: active.filter((employee) => joiningDate(employee) > addDays(today, -91)).length,
    averageService: Math.round(average(months) ?? 0),
    longestService: Math.max(0, ...months),
    movedSite: everyone
      .flatMap((employee) => employee.history || [])
      .filter((entry) => entry.type === "TRANSFER" && entry.date?.startsWith(year)).length,
    companies: countBy(active, (employee) => employee.employmentDetails?.company),
    designations: countBy(active, (employee) => employee.employmentDetails?.designation?.trim() || "Not set"),
    service: grouped(months, [
      ["Under 6 m", (n) => n < 6],
      ["6 to 12 m", (n) => n >= 6 && n < 12],
      ["1 to 2 y", (n) => n >= 12 && n < 24],
      ["2 to 5 y", (n) => n >= 24 && n < 60],
      ["Over 5 y", (n) => n >= 60],
    ]),
    ages: grouped(ages, [
      ["18 to 25", (n) => n <= 25],
      ["26 to 35", (n) => n > 25 && n <= 35],
      ["36 to 45", (n) => n > 35 && n <= 45],
      ["46 to 55", (n) => n > 45 && n <= 55],
      ["Over 55", (n) => n > 55],
    ]),
  });
});

// Forms sent before the date was kept fall back to the closest date there is.
const sentOn = (employee) =>
  indiaDay(employee.submittedAt || employee.resubmittedAt || employee.createdAt);

export const verificationInsights = handle(async (req, res) => {
  const scope = toEmployeeFilter(siteFilter(req.admin, req.query));
  const today = todayIST();
  const months = recentMonths(today, 6);
  const since = new Date(`${addDays(today, -91)}T00:00:00+05:30`);

  const [statuses, waiting, approved, rejections, stillRejected] = await Promise.all([
    Employee.aggregate([{ $match: scope }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Employee.find({ ...scope, status: { $in: ["SUBMITTED", "UNDER_VERIFICATION"] } })
      .select("submittedAt resubmittedAt createdAt")
      .lean(),
    Employee.find({
      ...scope,
      status: "APPROVED",
      approvalDate: { $gte: new Date(`${months[0]}-01T00:00:00+05:30`) },
    })
      .select("submittedAt resubmittedAt createdAt approvalDate")
      .lean(),
    Employee.find({ ...scope, "documentRejections.at": { $gte: since } })
      .select("documentRejections")
      .lean(),
    // Rejected before the history was kept, and not replaced yet
    Employee.find({ ...scope, "uploadedDocuments.status": "REJECTED" })
      .select("uploadedDocuments documentRejections")
      .lean(),
  ]);

  const names = [
    ...rejections
      .flatMap((employee) => employee.documentRejections)
      .filter((entry) => entry.at >= since),
    ...stillRejected.flatMap((employee) => {
      const known = new Set((employee.documentRejections || []).map((entry) => String(entry.documentId)));
      return employee.uploadedDocuments.filter(
        (document) =>
          document.status === "REJECTED" && document.uploadedAt >= since && !known.has(String(document._id))
      );
    }),
  ];
  const waited = waiting.map((employee) => daysInclusive(sentOn(employee), today) - 1);
  const byStatus = Object.fromEntries(statuses.map(({ _id, count }) => [_id, count]));

  res.json({
    success: true,
    submitted: byStatus.SUBMITTED || 0,
    reviewing: byStatus.UNDER_VERIFICATION || 0,
    sentBack: byStatus.CORRECTION_REQUIRED || 0,
    approvedThisMonth: approved.filter((employee) => indiaDay(employee.approvalDate) >= `${months.at(-1)}-01`).length,
    waited: grouped(waited, [
      ["Today", (n) => n <= 0],
      ["1 to 2 days", (n) => n >= 1 && n <= 2],
      ["3 to 5 days", (n) => n >= 3 && n <= 5],
      ["Over 5 days", (n) => n > 5],
    ]),
    rejectedDocuments: countBy(names, (document) => document.documentName || "Other"),
    daysToApprove: months.map((month) => {
      const days = average(
        approved
          .filter((employee) => indiaDay(employee.approvalDate).startsWith(month))
          .map((employee) => Math.max(0, daysInclusive(sentOn(employee), indiaDay(employee.approvalDate)) - 1))
      );
      return { month, days: days === null ? null : +days.toFixed(1) };
    }),
  });
});

// The seven days up to a date, for the Attendance page.
export const weekInsights = handle(async (req, res) => {
  const date = isValidDate(req.query.date) ? req.query.date : todayIST();
  const start = addDays(date, -6);
  const rows = await attendanceByDay(siteFilter(req.admin, req.query), start, date);
  res.json({
    success: true,
    days: Array.from({ length: 7 }, (_, index) => {
      const day = addDays(start, index);
      return rows.find((row) => row.date === day) || { date: day, rate: null };
    }),
  });
});

export const reportInsights = handle(async (req, res) => {
  const month = requireMonth(req.query.month);
  const scope = siteFilter(req.admin, req.query);
  const today = todayIST();
  const start = `${month}-01`;
  const end = monthEnd(month) < today ? monthEnd(month) : today;
  const months = recentMonths(month, 6);
  const previous = months.at(-2);

  const [rows, daily, previousDaily, byMonth] = await Promise.all([
    monthRegister(scope, month),
    attendanceByDay(scope, start, monthEnd(month)),
    attendanceByDay(scope, `${previous}-01`, monthEnd(previous)),
    attendanceByMonth(scope, months),
  ]);

  // Leave days that no approved paid leave covers are not paid.
  const paid = await Leave.find({
    employee: { $in: rows.filter((row) => row.LEAVE).map((row) => row.employee) },
    status: "APPROVED",
    type: { $ne: "UNPAID" },
    startDate: { $lte: monthEnd(month) },
    endDate: { $gte: start },
  })
    .select("employee startDate endDate")
    .lean();
  const unpaidLeave = rows.reduce(
    (total, row) =>
      total +
      row.days.filter((letter, index) => {
        const date = addDays(start, index);
        return (
          letter === "L" &&
          !paid.some(
            (leave) => leave.employee.equals(row.employee) && leave.startDate <= date && leave.endDate >= date
          )
        );
      }).length,
    0
  );

  res.json({
    success: true,
    month,
    previousMonth: previous,
    lastDay: Number(end.slice(8)),
    rows,
    daily,
    previousDaily,
    months: byMonth,
    unpaidLeave,
  });
});

export const leaveInsights = handle(async (req, res) => {
  const scope = siteFilter(req.admin, req.query);
  const today = todayIST();
  const year = today.slice(0, 4);
  const months = recentMonths(today, 6);
  const windowStart = addDays(today, -1);
  const windowEnd = addDays(today, 12);

  const [leaves, employees, policy, sites] = await Promise.all([
    Leave.find({
      ...scope,
      status: { $in: ["PENDING", "APPROVED"] },
      endDate: { $gte: [`${year}-01-01`, `${months[0]}-01`].sort()[0] },
    }).lean(),
    Employee.find({ ...toEmployeeFilter(scope), isActive: true, status: "APPROVED" })
      .select("personalDetails.dateOfJoining employmentDetails.joinedAt")
      .lean(),
    getPolicy(),
    sitesWithHR(),
  ]);

  const approved = leaves.filter((leave) => leave.status === "APPROVED");
  const waiting = leaves.filter((leave) => leave.status === "PENDING");
  const mySide = isHQ(req.admin) ? "HQ" : "SITE_HR";
  const forYou = waiting.filter((leave) => waitsFor(leave, sites) === mySide);
  const total = (list, start, end) =>
    list.reduce((sum, leave) => sum + leaveDaysBetween(leave, start, end), 0);
  const isPaid = (leave) => leave.type !== "UNPAID";
  const yearDays = (list) => total(list, `${year}-01-01`, `${year}-12-31`);

  // What HQ needs next to each request: the days left and who else is away.
  const joined = new Map(employees.map((employee) => [String(employee._id), joiningDate(employee)]));
  const others = await Leave.find({
    employee: { $in: waiting.map((leave) => leave.employee) },
    status: { $in: ["PENDING", "APPROVED"] },
  }).lean();
  const requests = Object.fromEntries(
    waiting.map((leave) => {
      const month = leave.startDate.slice(0, 7);
      const mine = others.filter((other) => other.employee.equals(leave.employee));
      return [
        leave._id,
        {
          leftAfter: leaveBalance({
            joined: joined.get(String(leave.employee)) || "",
            leaves: mine,
            month,
            policy,
          }).available,
          othersAway: new Set(
            approved
              .filter(
                (other) =>
                  other.company === leave.company &&
                  other.clientSite === leave.clientSite &&
                  !other.employee.equals(leave.employee) &&
                  other.startDate <= leave.endDate &&
                  other.endDate >= leave.startDate
              )
              .map((other) => String(other.employee))
          ).size,
        },
      ];
    })
  );

  const monthsEarned = (joinedOn) =>
    recentMonths(today, Number(today.slice(5, 7))).filter((month) => month >= joinedOn.slice(0, 7)).length;

  res.json({
    success: true,
    today,
    waiting: forYou.length,
    waitingElsewhere: waiting.length - forYou.length,
    oldestWaiting: Math.max(0, ...forYou.map((leave) => daysInclusive(indiaDay(leave.createdAt), today) - 1)),
    awayToday: new Set(
      approved
        .filter((leave) => leave.startDate <= today && leave.endDate >= today)
        .map((leave) => String(leave.employee))
    ).size,
    employees: employees.length,
    earned: employees.reduce((sum, employee) => sum + monthsEarned(joiningDate(employee)) * policy.leavePerMonth, 0),
    paidDays: yearDays(approved.filter(isPaid)),
    unpaidDays: yearDays(approved.filter((leave) => !isPaid(leave))),
    byType: ["EARNED", "SICK", "CASUAL", "UNPAID"].map((type) => ({
      type,
      days: yearDays(approved.filter((leave) => leave.type === type)),
    })),
    months: months.map((month) => ({
      month,
      paid: total(approved.filter(isPaid), `${month}-01`, monthEnd(month)),
      unpaid: total(approved.filter((leave) => !isPaid(leave)), `${month}-01`, monthEnd(month)),
    })),
    window: { start: windowStart, end: windowEnd },
    away: leaves
      .filter((leave) => leave.startDate <= windowEnd && leave.endDate >= windowStart)
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.employeeName.localeCompare(b.employeeName))
      .map(({ _id, employee, employeeName, clientSite, type, status, startDate, endDate, halfDay }) => ({
        _id, employee, employeeName, clientSite, type, status, startDate, endDate, halfDay,
      })),
    requests,
  });
});

export const payrollInsights = handle(async (req, res) => {
  const month = requireMonth(req.query.month);
  const scope = siteFilter(req.admin, req.query);
  const months = recentMonths(month, 6);

  const [byMonth, slips, previous, register, employees, overtime, deductions, leaves] = await Promise.all([
    Payslip.aggregate([
      { $match: { ...scope, month: { $in: months } } },
      { $group: { _id: "$month", net: { $sum: "$netPay" }, gross: { $sum: "$grossEarnings" } } },
    ]),
    Payslip.find({ ...scope, month }).lean(),
    Payslip.find({ month: months.at(-2) }).select("employee netPay").lean(),
    monthRegister(scope, month),
    // The people Generate payslips works on
    Employee.find({
      status: "APPROVED",
      ...toEmployeeFilter(scope),
      $or: [{ isActive: true }, { deactivatedAt: { $gte: new Date(`${month}-01T00:00:00+05:30`) } }],
    })
      .select("personalDetails.dateOfJoining employmentDetails.joinedAt")
      .lean(),
    // Requests that would change these payslips once HQ decides
    Overtime.countDocuments({ ...scope, status: "PENDING", date: { $gte: `${month}-01`, $lte: monthEnd(month) } }),
    Deduction.countDocuments({ ...scope, status: "PENDING", startMonth: { $lte: month } }),
    Leave.countDocuments({ ...scope, status: "PENDING", startDate: { $lte: monthEnd(month) }, endDate: { $gte: `${month}-01` } }),
  ]);

  const expected = employees.filter((employee) => joiningDate(employee) <= monthEnd(month));
  const expectedIds = expected.map((employee) => employee._id);
  const [withSalary, havePayslip] = await Promise.all([
    Salary.distinct("employee", { employee: { $in: expectedIds } }),
    // In any company, because a payslip stays with the company it was made for
    Payslip.distinct("employee", { month, employee: { $in: expectedIds } }),
  ]);
  const made = new Set(havePayslip.map(String));
  const sum = (...keys) => slips.reduce((total, slip) => total + keys.reduce((part, key) => part + (slip[key] || 0), 0), 0);
  const before = new Map(previous.map((slip) => [String(slip.employee), slip.netPay]));
  const companies = new Map();
  slips.forEach((slip) => companies.set(slip.company, (companies.get(slip.company) || 0) + slip.netPay));

  res.json({
    success: true,
    month,
    previousMonth: months.at(-2),
    months: months.map((key) => {
      const row = byMonth.find((item) => item._id === key);
      return { month: key, net: row?.net || 0, gross: row?.gross || 0 };
    }),
    unmarkedDays: register.reduce((total, row) => total + row.unmarked, 0),
    monthFinished: monthEnd(month) < todayIST(),
    expected: expected.length,
    withoutSalary: expected.length - withSalary.length,
    // Added after the payslips were made, so the page can offer to make theirs
    withoutPayslip: withSalary.filter((id) => !made.has(String(id))).length,
    undecided: { overtime, deductions, leaves },
    money: [
      { name: "Basic", value: sum("basic") },
      { name: "HRA", value: sum("hra") },
      { name: "Other allowances", value: sum("otherAllowances") },
      { name: "Overtime", value: sum("overtimePay") },
      { name: "Bonus", value: sum("bonus") },
      { name: "PF, ESI and tax deducted", value: sum("pf", "esi", "professionalTax"), deducted: true },
      { name: "Fines, advances and recoveries", value: sum("fines", "recoveries"), deducted: true },
      { name: "Other deductions", value: sum("otherDeductions"), deducted: true },
    ],
    companies: [...companies].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
    // Change in net pay for people who also had a payslip the month before
    changes: Object.fromEntries(
      slips
        .filter((slip) => before.has(String(slip.employee)))
        .map((slip) => [slip._id, slip.netPay - before.get(String(slip.employee))])
    ),
  });
});

const siteKey = (company, site) => `${company}|${site}`;

export const accountInsights = handle(async (req, res) => {
  const today = todayIST();
  // A day is on time when it is marked by noon the next day, so only days whose
  // noon has passed are counted.
  const deadline = (date) => new Date(`${addDays(date, 1)}T12:00:00+05:30`);
  const yesterday = addDays(today, -1);
  const end = deadline(yesterday) <= new Date() ? yesterday : addDays(today, -2);
  const start = addDays(end, -29);

  const [accounts, employees, records] = await Promise.all([
    Admin.find({ role: "HR", isActive: true }).select("name assignedCompany assignedSite").lean(),
    Employee.find({ status: "APPROVED" })
      .select("personalDetails.dateOfJoining employmentDetails isActive deactivatedAt earlierService")
      .lean(),
    Attendance.find({ attendanceDate: { $gte: start, $lte: end } })
      .select("company clientSite attendanceDate createdAt")
      .lean(),
  ]);

  const covered = new Set(accounts.map((admin) => siteKey(admin.assignedCompany, admin.assignedSite)));
  const sites = new Map();
  for (const employee of employees) {
    const { company, clientSite } = employee.employmentDetails || {};
    const key = siteKey(company, clientSite);
    const site = sites.get(key) || { company, clientSite, employees: 0, expected: 0, onTime: 0 };
    if (employee.isActive) site.employees += 1;
    for (const { joined, left } of servicePeriods(employee)) {
      const from = [start, joined].sort().at(-1);
      const to = [end, left || end].sort()[0];
      if (from <= to) site.expected += daysInclusive(from, to);
    }
    sites.set(key, site);
  }
  for (const record of records) {
    const site = sites.get(siteKey(record.company, record.clientSite));
    if (site && record.createdAt <= deadline(record.attendanceDate)) site.onTime += 1;
  }

  res.json({
    success: true,
    onTime: accounts
      .map((admin) => ({ admin, site: sites.get(siteKey(admin.assignedCompany, admin.assignedSite)) }))
      .filter(({ site }) => site?.expected)
      .map(({ admin, site }) => ({
        id: admin._id,
        name: admin.name,
        site: admin.assignedSite,
        rate: Math.min(100, Math.round((site.onTime / site.expected) * 100)),
      }))
      .sort((a, b) => a.rate - b.rate || a.name.localeCompare(b.name)),
    sitesWithoutLogin: [...sites]
      .filter(([key, site]) => site.employees > 0 && !covered.has(key))
      .map(([, { company, clientSite, employees: count }]) => ({ company, clientSite, employees: count }))
      .sort((a, b) => b.employees - a.employees),
  });
});
