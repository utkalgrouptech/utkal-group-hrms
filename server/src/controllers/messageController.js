// WhatsApp messages HR sends from their own WhatsApp. The server writes the
// text and finds the number; HR presses Send, so no paid service is needed.
import { workMode } from "../config/workOptions.js";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { companyName } from "../config/companies.js";
import Deduction, { DEDUCTION_KINDS } from "../models/Deduction.js";
import Duty from "../models/Duty.js";
import Employee from "../models/Employee.js";
import EmployeeLogin from "../models/EmployeeLogin.js";
import Leave from "../models/Leave.js";
import Payslip from "../models/Payslip.js";
import { addHistory } from "../services/employeeHistory.js";
import { createPayslipPdf } from "../services/payslipPdf.js";
import { HttpError, handle } from "../utils/http.js";
import { addDays, isValidDate, todayIST } from "../utils/dates.js";
import { whatsappNumber } from "../utils/phone.js";
import { assertObjectId, findScopedEmployee, siteFilter, toEmployeeFilter } from "../utils/scope.js";

const LINK_DAYS = 30;
const LEAVE_NAMES = { EARNED: "earned leave", SICK: "sick leave", CASUAL: "casual leave", UNPAID: "Leave Without Pay" };

const inr = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;
const day = (value, extra = {}) =>
  new Date(`${value}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC", ...extra });
const monthName = (month) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

const find = async (Model, admin, id, filter, problem) => {
  if (typeof id !== "string") throw new HttpError(400, "Please choose a record");
  assertObjectId(id);
  const record = await Model.findOne({ ...siteFilter(admin), ...filter, _id: id });
  if (!record) throw new HttpError(404, problem);
  return record;
};

// Each writes { employee, company, lines } and may return the record, on which
// the time of the message is kept.
const WRITERS = {
  PAYSLIP: async (req) => {
    const slip = await find(Payslip, req.admin, req.body.id, { status: { $in: ["FINALIZED", "PAID"] } }, "Finalize this payslip first");
    // The same link is used again while it works, so older messages keep working.
    const saved = await Payslip.findById(slip._id).select("+shareToken +shareUntil").lean();
    const token =
      saved.shareToken && saved.shareUntil > new Date() ? saved.shareToken : crypto.randomBytes(24).toString("base64url");
    await Payslip.updateOne(
      { _id: slip._id },
      { shareToken: token, shareUntil: new Date(Date.now() + LINK_DAYS * 86400000) },
      { timestamps: false }
    );
    return {
      record: slip,
      lines: [
        `Your salary slip for *${monthName(slip.month)}* is ready.`,
        "",
        `Paid days: ${slip.paidDays} of ${slip.daysInMonth}`,
        `Earnings: ${inr(slip.grossEarnings)}`,
        ...(slip.overtimePay ? [`(with ${slip.overtimeHours} hours of overtime: ${inr(slip.overtimePay)})`] : []),
        `Deductions: ${inr(slip.totalDeductions)}`,
        `*Net pay: ${inr(slip.netPay)}*`,
        ...(slip.status === "PAID" ? ["The salary has been paid."] : []),
        "",
        `Salary slip (PDF, opens for ${LINK_DAYS} days):`,
        `${req.protocol}://${req.get("host")}/api/share/payslip/${token}`,
        "",
        "This link is private. Please do not forward it.",
      ],
    };
  },

  LEAVE: async (req) => {
    const leave = await find(Leave, req.admin, req.body.id, { status: { $in: ["APPROVED", "REJECTED", "CANCELLED"] } }, "This leave is not decided yet");
    const when = leave.startDate === leave.endDate ? day(leave.startDate) : `${day(leave.startDate)} to ${day(leave.endDate)}`;
    const length = leave.halfDay ? "half a day" : `${leave.days} ${leave.days === 1 ? "day" : "days"}`;
    return {
      record: leave,
      lines: [
        `Your ${LEAVE_NAMES[leave.type]} (${when}, ${length}) is *${leave.status.toLowerCase()}*.`,
        ...(leave.status === "APPROVED" && !leave.halfDay ? [`Your duty starts again after ${day(leave.endDate)}.`] : []),
        ...(leave.status === "APPROVED" && leave.type === "UNPAID" ? ["These days are not paid."] : []),
        ...(leave.status === "REJECTED" ? [`Reason: ${leave.reviewRemarks}`] : []),
        ...(leave.status === "APPROVED" && leave.reviewRemarks ? [`Remarks: ${leave.reviewRemarks}`] : []),
        ...(leave.status === "CANCELLED" && leave.cancelReason ? [`Reason: ${leave.cancelReason}`] : []),
      ],
    };
  },

  DEDUCTION: async (req) => {
    const item = await find(Deduction, req.admin, req.body.id, { status: "APPROVED" }, "HQ has not approved this deduction yet");
    return {
      record: item,
      lines: [
        item.kind === "ADVANCE"
          ? `Your advance of *${inr(item.amount)}* (${day(item.date)}) is recorded.`
          : `A deduction of *${inr(item.amount)}* is recorded.`,
        `${DEDUCTION_KINDS[item.kind]}: ${item.reason}`,
        item.months > 1
          ? `It is taken from your salary over ${item.months} months from ${monthName(item.startMonth)}, about ${inr(Math.round(item.amount / item.months))} a month.`
          : `It is taken from your salary of ${monthName(item.startMonth)}.`,
        "Please contact HR if you do not agree.",
      ],
    };
  },

  // Only right after HR made the login: the password must be the temporary one.
  LOGIN: async (req) => {
    const employee = await findScopedEmployee(req.admin, req.body.employee);
    const login = await EmployeeLogin.findOne({ employee: employee._id, isActive: true, temporary: true }).select("+password");
    if (!login || !(await bcrypt.compare(String(req.body.password || ""), login.password))) {
      throw new HttpError(409, "Please make a new temporary password first");
    }
    return {
      employee: employee._id,
      lines: [
        "You can now see your duty, leave and salary slips, and ask for leave, on your phone.",
        "",
        `Open: ${process.env.CLIENT_URL || `${req.protocol}://${req.get("host")}`}`,
        `Employee ID: *${employee.employeeId}*`,
        `Temporary password: *${req.body.password}*`,
        "",
        `Choose your own password when you sign in. This one works until ${day(login.temporaryUntil.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }))}.`,
        "Please do not share it with anyone.",
      ],
    };
  },

  DUTY: async (req) => {
    const { employee, start } = req.body;
    if (typeof employee !== "string" || !isValidDate(start)) throw new HttpError(400, "Please choose a week");
    assertObjectId(employee);
    const duties = await Duty.find({ ...siteFilter(req.admin), employee, date: { $gte: start, $lte: addDays(start, 6) } })
      .sort({ date: 1 })
      .lean();
    if (!duties.length) throw new HttpError(404, "Nothing is planned for this person in this week");
    return {
      employee,
      lines: [
        `Your duty from *${day(start, { year: undefined })} to ${day(addDays(start, 6))}*:`,
        "",
        ...duties.map((duty) => {
          const date = day(duty.date, { weekday: "short", year: undefined });
          return duty.off
            ? `${date}: weekly off`
            : `${date}: ${duty.shiftName}, ${duty.startTime} to ${duty.endTime}, ${workMode(duty.workMode)}${duty.post ? `, ${duty.post}` : ""}`;
        }),
      ],
    };
  },
};

export const writeMessage = handle(async (req, res) => {
  const writer = Object.hasOwn(WRITERS, String(req.body.type)) && WRITERS[req.body.type];
  if (!writer) throw new HttpError(400, "Unknown message");
  const { record, lines, employee: id = record.employee } = await writer(req);

  const employee = await Employee.findById(id)
    .select("personalDetails.name employmentDetails.company addresses.present.phoneNo addresses.permanent.phoneNo whatsappNumber")
    .lean();
  if (!employee) throw new HttpError(404, "Employee not found");
  const phone = [employee.whatsappNumber, employee.addresses?.present?.phoneNo, employee.addresses?.permanent?.phoneNo]
    .map(whatsappNumber)
    .find(Boolean);

  if (record && phone) {
    await record.constructor.updateOne({ _id: record._id }, { messagedAt: new Date() }, { timestamps: false });
  }
  res.json({
    success: true,
    phone: phone || "",
    name: employee.personalDetails.name,
    employee: employee._id,
    text: [
      `Dear ${employee.personalDetails.name},`,
      "",
      ...lines,
      "",
      `HR, ${companyName(record?.company || employee.employmentDetails.company)}`,
    ].join("\n"),
  });
});

// Site HR can add the number of someone at their own site while sending.
export const saveNumber = handle(async (req, res) => {
  const number = whatsappNumber(req.body.number);
  if (!number) throw new HttpError(400, "Please enter a 10-digit mobile number");
  if (typeof req.body.employee !== "string") throw new HttpError(400, "Please choose an employee");
  assertObjectId(req.body.employee);
  const employee = await Employee.findOne({
    _id: req.body.employee,
    status: "APPROVED",
    ...toEmployeeFilter(siteFilter(req.admin)),
  });
  if (!employee) throw new HttpError(404, "Employee not found in your site");

  const to = number.slice(2);
  if (employee.whatsappNumber !== to) {
    addHistory(employee, req.admin, {
      type: "EDIT",
      date: todayIST(),
      changes: [{ label: "WhatsApp number", from: employee.whatsappNumber || "", to }],
    });
    employee.whatsappNumber = to;
    await employee.save();
  }
  res.json({ success: true, message: "WhatsApp number saved" });
});

// Opened from the message without a login. The long random token is the key; it
// stops working after 30 days or when HQ reopens the payslip.
export const openPayslip = handle(async (req, res) => {
  res.set({ "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" });
  const slip = /^[\w-]{32}$/.test(req.params.token)
    ? await Payslip.findOne({
        shareToken: req.params.token,
        shareUntil: { $gt: new Date() },
        status: { $in: ["FINALIZED", "PAID"] },
      }).lean()
    : null;
  if (!slip) {
    return res
      .status(404)
      .type("html")
      .send(
        '<!doctype html><meta name="viewport" content="width=device-width"><title>Link ended</title><p style="font:16px sans-serif;margin:3rem 1.5rem;text-align:center">This link no longer works. Please ask HR to send the salary slip again.</p>'
      );
  }
  const pdf = await createPayslipPdf(slip);
  res
    .type("pdf")
    .set("Content-Disposition", `inline; filename="Salary-slip-${slip.employeeId.replace(/[^\w-]/g, "_")}-${slip.month}.pdf"`)
    .send(pdf);
});
