// Reminders for the bell in the top bar. They are worked out from the records
// each time, so one disappears as soon as the work is done.
import Admin from "../models/Admin.js";
import Attendance from "../models/Attendance.js";
import Deduction from "../models/Deduction.js";
import Employee from "../models/Employee.js";
import Exit from "../models/Exit.js";
import Leave from "../models/Leave.js";
import Overtime from "../models/Overtime.js";
import Payslip from "../models/Payslip.js";
import { toDecide } from "../services/leaveRequest.js";
import { HttpError, handle } from "../utils/http.js";
import { addDays, joiningDate, todayIST } from "../utils/dates.js";
import { isHQ, siteFilter, toEmployeeFilter } from "../utils/scope.js";

export const NOTIFICATION_KEYS = ["applications", "leaveRequests", "attendanceAlerts", "payRequests", "payrollReminders"];

// Accounts only gets reminders about payments.
const keysFor = (admin) => (admin.role === "ACCOUNTS" ? ["payrollReminders"] : NOTIFICATION_KEYS);

const preferences = (admin) =>
  Object.fromEntries(keysFor(admin).map((key) => [key, admin.notifications?.[key] !== false]));

const count = (number, one, many) => `${number} ${number === 1 ? one : many}`;
const weekAgo = () => new Date(Date.now() - 7 * 86400000);

const applications = async (admin, scope) => {
  const waiting = (status) => Employee.countDocuments({ ...toEmployeeFilter(scope), status });

  if (isHQ(admin)) {
    const [submitted, reviewing] = await Promise.all([waiting("SUBMITTED"), waiting("UNDER_VERIFICATION")]);
    return [
      submitted && { text: `${count(submitted, "application is", "applications are")} waiting for verification`, link: "/document-verification" },
      reviewing && { text: `${count(reviewing, "application is", "applications are")} still being verified`, link: "/document-verification" },
    ];
  }
  const corrections = await waiting("CORRECTION_REQUIRED");
  return [
    corrections && { text: `HQ sent back ${count(corrections, "application", "applications")} for correction`, link: "/employees?status=CORRECTION_REQUIRED" },
  ];
};

const leaveRequests = async (admin, scope) => {
  const pending = await Leave.countDocuments({ ...scope, ...(await toDecide(admin)) });
  const waiting = pending && { text: `${count(pending, "leave request needs", "leave requests need")} your decision`, link: "/leaves" };
  if (isHQ(admin)) return [waiting];
  const reviewed = await Leave.find({
    ...scope,
    requestedBy: admin._id,
    status: { $in: ["APPROVED", "REJECTED"] },
    reviewedAt: { $gte: weekAgo() },
  }).select("status").lean();
  const approved = reviewed.filter((leave) => leave.status === "APPROVED").length;
  const rejected = reviewed.length - approved;
  return [
    waiting,
    approved && { text: `${count(approved, "leave request was", "leave requests were")} approved this week`, link: "/leaves" },
    rejected && { text: `${count(rejected, "leave request was", "leave requests were")} rejected this week`, link: "/leaves" },
  ];
};

const attendanceAlerts = async (admin, scope) => {
  const today = todayIST();
  const yesterday = addDays(today, -1);
  const employees = await Employee.find({ ...toEmployeeFilter(scope), isActive: true, status: "APPROVED" })
    .select("personalDetails.dateOfJoining employmentDetails.joinedAt")
    .lean();
  const ids = employees.map((employee) => employee._id);

  const records = await Attendance.find({
    employee: { $in: ids },
    attendanceDate: { $in: [today, yesterday] },
  }).select("employee attendanceDate status checkIn checkOut").lean();

  const unmarked = (date) => {
    const marked = new Set(
      records.filter((record) => record.attendanceDate === date).map((record) => String(record.employee))
    );
    return employees.filter(
      (employee) => joiningDate(employee) <= date && !marked.has(String(employee._id))
    ).length;
  };
  const [todayMissing, yesterdayMissing] = [unmarked(today), unmarked(yesterday)];
  const noCheckOut = records.filter(
    (record) => record.attendanceDate === yesterday && record.checkIn && !record.checkOut
  ).length;

  return [
    todayMissing && { text: `Attendance is not marked today for ${count(todayMissing, "employee", "employees")}`, link: "/attendance" },
    yesterdayMissing && { text: `Attendance was not marked yesterday for ${count(yesterdayMissing, "employee", "employees")}`, link: "/attendance" },
    noCheckOut && { text: `${count(noCheckOut, "employee has", "employees have")} no check-out time for yesterday`, link: "/attendance" },
  ];
};

// Overtime and deductions: waiting for HQ, or decided for Site HR.
const payRequests = async (admin, scope) => {
  if (isHQ(admin)) {
    const [overtime, deductions] = await Promise.all([
      Overtime.countDocuments({ ...scope, status: "PENDING" }),
      Deduction.countDocuments({ ...scope, status: "PENDING" }),
    ]);
    return [
      overtime && { text: `${count(overtime, "overtime entry needs", "overtime entries need")} your approval`, link: "/overtime" },
      deductions && { text: `${count(deductions, "fine or deduction needs", "fines and deductions need")} your approval`, link: "/deductions" },
    ];
  }
  const mine = { ...scope, requestedBy: admin._id, reviewedAt: { $gte: weekAgo() } };
  const [overtime, deductions] = await Promise.all([
    Overtime.countDocuments({ ...mine, status: "REJECTED" }),
    Deduction.countDocuments({ ...mine, status: { $in: ["APPROVED", "REJECTED"] } }),
  ]);
  return [
    overtime && { text: `HQ rejected ${count(overtime, "overtime entry", "overtime entries")} this week`, link: "/overtime" },
    deductions && { text: `HQ decided ${count(deductions, "fine or deduction", "fines and deductions")} this week`, link: "/deductions" },
  ];
};

const payrollReminders = async (admin, scope) => {
  if (admin.role === "ACCOUNTS") {
    const [salaries, settlements] = await Promise.all([
      Payslip.countDocuments({ status: "FINALIZED", exit: null }),
      Exit.countDocuments({ status: "SETTLED" }),
    ]);
    return [
      salaries && { text: `${count(salaries, "salary is", "salaries are")} ready to pay`, link: "/" },
      settlements && { text: `${count(settlements, "final settlement is", "final settlements are")} ready to pay`, link: "/" },
    ];
  }
  if (!isHQ(admin)) {
    const ready = await Payslip.countDocuments({
      ...scope, status: { $in: ["FINALIZED", "PAID"] }, finalizedAt: { $gte: weekAgo() },
    });
    return [ready && { text: `${count(ready, "new payslip is", "new payslips are")} ready to download`, link: "/payroll" }];
  }

  const lastMonth = addDays(`${todayIST().slice(0, 7)}-01`, -1).slice(0, 7);
  const [all, drafts, unpaid, exits] = await Promise.all([
    Payslip.countDocuments({ ...scope, month: lastMonth }),
    Payslip.countDocuments({ ...scope, status: "DRAFT", month: { $lte: lastMonth } }),
    Payslip.countDocuments({ ...scope, status: "FINALIZED", exit: null }),
    Exit.countDocuments({ ...scope, status: { $in: ["OPEN", "SETTLED"] }, lastWorkingDay: { $lte: todayIST() } }),
  ]);
  return [
    !all && { text: "Last month's payslips are not generated yet", link: "/payroll" },
    drafts && { text: `${count(drafts, "payslip is", "payslips are")} still a draft`, link: "/payroll" },
    unpaid && { text: `${count(unpaid, "finalized payslip is", "finalized payslips are")} not marked as paid`, link: "/payroll" },
    exits && { text: `${count(exits, "final settlement is", "final settlements are")} not finished`, link: "/exits" },
  ];
};

const SOURCES = { applications, leaveRequests, attendanceAlerts, payRequests, payrollReminders };

export const getNotifications = handle(async (req, res) => {
  const scope = siteFilter(req.admin);
  const wanted = preferences(req.admin);

  const lists = await Promise.all(
    keysFor(req.admin).filter((key) => wanted[key]).map(async (key) =>
      (await SOURCES[key](req.admin, scope)).filter(Boolean).map((item) => ({ ...item, type: key }))
    )
  );
  res.json({ success: true, notifications: lists.flat(), preferences: wanted });
});

export const saveNotificationPreferences = handle(async (req, res) => {
  const values = {};
  for (const key of keysFor(req.admin)) {
    if (typeof req.body[key] !== "boolean") throw new HttpError(400, "Please send every choice");
    values[`notifications.${key}`] = req.body[key];
  }
  await Admin.updateOne({ _id: req.admin._id }, values);
  res.json({
    success: true,
    message: "Preferences saved",
    preferences: Object.fromEntries(keysFor(req.admin).map((key) => [key, req.body[key]])),
  });
});
