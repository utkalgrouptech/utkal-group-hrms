// Fines, advances and other money taken from salaries. Site HR asks, HQ decides.
import { PAYROLL_RULES } from "../config/payrollRules.js";
import Deduction, { DEDUCTION_KINDS } from "../models/Deduction.js";
import Payslip from "../models/Payslip.js";
import Salary from "../models/Salary.js";
import { LOCKED_SLIPS, takenAmounts } from "../services/deductionService.js";
import { HttpError, handle } from "../utils/http.js";
import { addDays, isValidDate, isValidMonth, todayIST } from "../utils/dates.js";
import { assertObjectId, employeeSnapshot, findScopedEmployee, isHQ, seesPay, siteFilter } from "../utils/scope.js";

export const getDeductions = handle(async (req, res) => {
  const pay = seesPay(req.admin);
  const list = await Deduction.find({
    ...siteFilter(req.admin, req.query),
    ...(pay && !isHQ(req.admin) && { status: { $in: ["APPROVED", "CLOSED"] } }),
  })
    .populate("requestedBy", "name")
    .populate("reviewedBy", "name")
    .sort({ createdAt: -1 })
    .lean();

  const ids = list.map(({ _id }) => _id);
  const [taken, salaries] = await Promise.all([
    takenAmounts(ids, LOCKED_SLIPS),
    pay ? Salary.find({ employee: { $in: list.map((item) => item.employee) } }).lean() : [],
  ]);
  const grossOf = new Map(
    salaries.map((salary) => [String(salary.employee), salary.basic + salary.hra + salary.otherAllowances])
  );

  res.json({
    success: true,
    showsPay: pay,
    kinds: DEDUCTION_KINDS,
    deductions: list.map((item) => {
      const recovered = taken.get(String(item._id)) || 0;
      const gross = grossOf.get(String(item.employee));
      return {
        ...item,
        recovered,
        balance: item.status === "APPROVED" ? item.amount - recovered : 0,
        // The most the law allows as fines from a full month's wages
        ...(item.kind === "FINE" && gross && { fineLimit: Math.floor(gross * PAYROLL_RULES.fineLimit) }),
      };
    }),
  });
});

export const addDeduction = handle(async (req, res) => {
  const employee = await findScopedEmployee(req.admin, req.body.employee);
  const { kind, reason, date, amount, months = 1, startMonth, heard } = req.body;

  if (typeof kind !== "string" || !Object.hasOwn(DEDUCTION_KINDS, kind)) throw new HttpError(400, "Please choose what it is for");
  if (typeof reason !== "string" || !reason.trim()) throw new HttpError(400, "Please enter a reason");
  if (!isValidDate(date) || date > todayIST()) throw new HttpError(400, "Please choose a date up to today");
  if (!Number.isInteger(amount) || amount < 1 || amount > 10000000) throw new HttpError(400, "Please enter the amount in whole rupees");
  if (!Number.isInteger(months) || months < 1 || months > 36) throw new HttpError(400, "Choose 1 to 36 months");
  if (!isValidMonth(startMonth)) throw new HttpError(400, "Please choose the first salary month");
  const lastMonth = addDays(`${todayIST().slice(0, 7)}-01`, -1).slice(0, 7);
  if (startMonth < lastMonth) throw new HttpError(400, "The first salary month cannot be before last month");
  if (kind === "FINE" && months > 1) throw new HttpError(400, "A fine is taken at once, not over months");
  if (kind === "FINE" && heard !== true) {
    throw new HttpError(400, "A fine needs the employee's side first. Tick that they were asked to explain.");
  }

  const hq = isHQ(req.admin);
  const deduction = await Deduction.create({
    ...employeeSnapshot(employee),
    kind,
    reason,
    date,
    amount,
    months,
    startMonth,
    heard: heard === true,
    requestedBy: req.admin._id,
    status: hq ? "APPROVED" : "PENDING",
    ...(hq && { reviewedBy: req.admin._id, reviewedAt: new Date() }),
  });
  const done = await Payslip.exists({ employee: employee._id, month: startMonth, ...LOCKED_SLIPS });
  res.status(201).json({
    success: true,
    message: `${hq ? "Deduction saved" : "Sent to HQ for approval"}.${done ? " That month's payslip is already finalized, so it is taken from the next one." : ""}`,
    deduction,
  });
});

export const reviewDeduction = handle(async (req, res) => {
  assertObjectId(req.params.id);
  const { status, remarks = "" } = req.body;
  if (!["APPROVED", "REJECTED"].includes(status)) throw new HttpError(400, "Status must be APPROVED or REJECTED");
  if (typeof remarks !== "string") throw new HttpError(400, "Remarks must be text");
  if (status === "REJECTED" && !remarks.trim()) throw new HttpError(400, "Please give a reason for rejecting");

  // Matching on PENDING stops two admins deciding the same request.
  const deduction = await Deduction.findOneAndUpdate(
    { _id: req.params.id, status: "PENDING" },
    { status, reviewRemarks: remarks, reviewedBy: req.admin._id, reviewedAt: new Date() },
    { returnDocument: "after", runValidators: true }
  );
  if (!deduction) throw new HttpError(409, "This request is no longer waiting");
  res.json({ success: true, message: `Deduction ${status.toLowerCase()}`, deduction });
});

// Site HR can take back a request. HQ can also stop one that is running: what
// was already taken stays on the payslips, the rest is not taken.
export const cancelDeduction = handle(async (req, res) => {
  assertObjectId(req.params.id);
  const deduction = await Deduction.findOneAndUpdate(
    {
      ...siteFilter(req.admin),
      _id: req.params.id,
      status: { $in: isHQ(req.admin) ? ["PENDING", "APPROVED"] : ["PENDING"] },
    },
    { status: "CANCELLED", ...(isHQ(req.admin) && { reviewedBy: req.admin._id, reviewedAt: new Date() }) },
    { returnDocument: "after" }
  );
  if (!deduction) throw new HttpError(409, "This one cannot be cancelled");
  const recovered = (await takenAmounts([deduction._id], LOCKED_SLIPS)).get(String(deduction._id)) || 0;
  res.json({
    success: true,
    message: recovered ? `Stopped. ₹${recovered.toLocaleString("en-IN")} was already taken; the rest will not be.` : "Deduction cancelled",
    deduction,
  });
});
