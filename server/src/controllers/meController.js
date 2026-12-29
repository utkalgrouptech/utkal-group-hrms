// The employee's own page: a few details about themselves, and asking for
// leave. Everything here is found through req.employee, never through an ID
// from the browser, so nobody can open another person's records.
import bcrypt from "bcryptjs";
import { companyName } from "../config/companies.js";
import { workMode } from "../config/workOptions.js";
import { createEmployeeToken } from "../middleware/employeeAuth.js";
import { clearFailedLogins } from "../middleware/loginLimiter.js";
import Admin from "../models/Admin.js";
import Attendance from "../models/Attendance.js";
import Duty from "../models/Duty.js";
import Employee from "../models/Employee.js";
import EmployeeLogin from "../models/EmployeeLogin.js";
import Leave from "../models/Leave.js";
import Payslip from "../models/Payslip.js";
import { getPolicy } from "../models/Policy.js";
import { STATUSES } from "../services/analytics.js";
import { leaveBalance } from "../services/leaveBalance.js";
import { dayOffChecker, leaveDates } from "../services/leaveDays.js";
import { requestLeave } from "../services/leaveRequest.js";
import { assertLeaveUnlocked } from "../services/payrollLock.js";
import { createPayslipPdf } from "../services/payslipPdf.js";
import { addDays, isValidDate, joiningDate, todayIST } from "../utils/dates.js";
import { HttpError, handle } from "../utils/http.js";
import { assertObjectId } from "../utils/scope.js";

const WRONG = "Wrong employee ID or password";
const OLDEST_LEAVE = 30; // days back an employee may still ask for
const ISSUED = { $in: ["FINALIZED", "PAID"] };
// Compared when the ID does not exist, so both answers take the same time.
const NO_PASSWORD = bcrypt.hashSync("no such login", 12);

// "ug 1234" and "UG-1234" as typed on a phone
const cleanId = (value) => String(value).trim().toUpperCase().replace(/\s+/g, "");

export const signIn = handle(async (req, res) => {
  const { employeeId, password } = req.body;
  if (typeof employeeId !== "string" || typeof password !== "string" || !employeeId.trim() || !password) {
    throw new HttpError(400, "Please enter your employee ID and password");
  }
  const employee = await Employee.findOne({ employeeId: cleanId(employeeId) }).select("isActive status").lean();
  const login = employee && (await EmployeeLogin.findOne({ employee: employee._id }).select("+password"));
  if (!(await bcrypt.compare(password, login?.password || NO_PASSWORD)) || !login) throw new HttpError(401, WRONG);
  clearFailedLogins(req);

  if (!login.isActive || !employee.isActive || employee.status !== "APPROVED") {
    throw new HttpError(403, "Your login is closed. Please contact your Site HR.");
  }
  if (login.temporary && login.temporaryUntil < new Date()) {
    throw new HttpError(403, "This temporary password has ended. Please ask your Site HR for a new one.");
  }
  await EmployeeLogin.updateOne({ _id: login._id }, { lastLoginAt: new Date() }, { timestamps: false });
  res.json({ success: true, token: createEmployeeToken(login) });
});

export const changePassword = handle(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
    throw new HttpError(400, "Please enter your current and new password");
  }
  if (newPassword.length < 8) throw new HttpError(400, "The new password must be at least 8 characters");
  if (newPassword.toUpperCase().includes(req.employee.employeeId.toUpperCase())) {
    throw new HttpError(400, "Please do not use your employee ID in the password");
  }

  const login = await EmployeeLogin.findById(req.login._id).select("+password");
  if (!(await bcrypt.compare(currentPassword, login.password))) {
    throw new HttpError(400, "The current password is not correct");
  }
  if (currentPassword === newPassword) throw new HttpError(400, "The new password must be different");

  login.password = await bcrypt.hash(newPassword, 12);
  login.temporary = false;
  login.temporaryUntil = null;
  login.tokenVersion += 1;
  await login.save();
  clearFailedLogins(req);
  res.json({ success: true, message: "Password saved", token: createEmployeeToken(login) });
});

// Until the temporary password is changed, nothing else opens.
export const ownPasswordFirst = (req, res, next) =>
  req.login.temporary
    ? res.status(403).json({ success: false, message: "Please choose your own password first" })
    : next();

export const getMe = handle(async (req, res) => {
  const { employeeId, personalDetails, employmentDetails: job } = req.employee;
  const siteHR = await Admin.findOne({
    role: "HR",
    isActive: true,
    assignedCompany: job.company,
    assignedSite: job.clientSite,
  }).select("name");
  res.json({
    success: true,
    mustChangePassword: req.login.temporary,
    me: {
      name: personalDetails.name,
      employeeId,
      designation: job.designation || "",
      company: companyName(job.company),
      site: job.clientSite,
      joinedOn: joiningDate(req.employee),
      siteHR: siteHR?.name || "",
    },
  });
});

export const getHome = handle(async (req, res) => {
  const mine = { employee: req.employee._id };
  const today = todayIST();
  const month = today.slice(0, 7);
  const year = today.slice(0, 4);
  const lastDay = addDays(today, 6);

  const [duties, attendance, leaves, payslips, policy] = await Promise.all([
    Duty.find({ ...mine, date: { $gte: today, $lte: lastDay } }).lean(),
    Attendance.find({ ...mine, attendanceDate: { $gte: `${month}-01`, $lte: today } }).select("status").lean(),
    Leave.find({ ...mine, endDate: { $gte: [`${year}-01-01`, addDays(today, -180)].sort()[0] } })
      .sort({ startDate: -1 })
      .lean(),
    Payslip.find({ ...mine, status: ISSUED }).select("month netPay status").sort({ month: -1 }).limit(12).lean(),
    getPolicy(),
  ]);
  const { isOff } = await dayOffChecker({ employees: [req.employee._id], start: today, end: lastDay, policy });
  const { company } = req.employee.employmentDetails;
  const counted = leaves.filter((leave) => ["PENDING", "APPROVED"].includes(leave.status));
  const away = new Set(
    counted.filter((leave) => leave.status === "APPROVED" && !leave.halfDay).flatMap(leaveDates)
  );

  res.json({
    success: true,
    today,
    week: Array.from({ length: 7 }, (_, index) => {
      const date = addDays(today, index);
      const duty = duties.find((item) => item.date === date);
      return {
        date,
        leave: away.has(date),
        off: isOff(req.employee._id, company, date),
        shift: duty?.shiftName || "",
        start: duty?.startTime || "",
        end: duty?.endTime || "",
        mode: duty?.shiftName ? workMode(duty.workMode) : "",
        post: duty?.post || "",
      };
    }),
    attendance: Object.fromEntries(
      STATUSES.map((status) => [status, attendance.filter((record) => record.status === status).length])
    ),
    balance: leaveBalance({
      joined: joiningDate(req.employee),
      leaves: counted.filter((leave) => leave.endDate >= `${year}-01-01` && leave.startDate <= `${year}-12-31`),
      month,
      policy,
    }),
    leaves: leaves.map(({ _id, type, startDate, endDate, days, halfDay, reason, status, reviewRemarks, cancelReason }) => ({
      _id, type, startDate, endDate, days, halfDay, reason, status, reviewRemarks, cancelReason,
    })),
    payslips: payslips.map(({ _id, month: of, netPay, status }) => ({ _id, month: of, netPay, status })),
  });
});

export const askLeave = handle(async (req, res) => {
  const { type, startDate, endDate, halfDay, reason, contactPhone } = req.body;
  const today = todayIST();
  if (isValidDate(startDate) && startDate < addDays(today, -OLDEST_LEAVE)) {
    throw new HttpError(400, "This is too long ago. Please ask your Site HR.");
  }
  if (isValidDate(endDate) && endDate > addDays(today, 365)) {
    throw new HttpError(400, "Please choose dates within the next year");
  }
  if (isValidDate(startDate)) {
    await assertLeaveUnlocked({
      employee: req.employee._id,
      startDate,
      endDate: isValidDate(endDate) && !halfDay ? endDate : startDate,
    }).catch(() => {
      throw new HttpError(409, "The salary of that month is already final. Please ask your Site HR.");
    });
  }
  await requestLeave(
    req.employee,
    { type, startDate, endDate, halfDay, reason, contactPhone },
    { askedByEmployee: true }
  );
  res.status(201).json({ success: true, message: "Your request was sent to your Site HR" });
});

export const withdrawLeave = handle(async (req, res) => {
  assertObjectId(req.params.id);
  const { matchedCount } = await Leave.updateOne(
    { _id: req.params.id, employee: req.employee._id, status: "PENDING" },
    { status: "CANCELLED", cancelReason: "Withdrawn by the employee" }
  );
  if (!matchedCount) throw new HttpError(409, "Only a waiting request can be withdrawn. Please ask your Site HR.");
  res.json({ success: true, message: "Request withdrawn" });
});

export const downloadMyPayslip = handle(async (req, res) => {
  assertObjectId(req.params.id);
  const slip = await Payslip.findOne({ _id: req.params.id, employee: req.employee._id, status: ISSUED }).lean();
  if (!slip) throw new HttpError(404, "Salary slip not found");
  const pdf = await createPayslipPdf(slip);
  res
    .type("pdf")
    .set("Cache-Control", "private, no-store")
    .attachment(`Salary-slip-${slip.employeeId.replace(/[^\w-]/g, "_")}-${slip.month}.pdf`)
    .send(pdf);
});
