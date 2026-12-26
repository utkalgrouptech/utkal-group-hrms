import mongoose from "mongoose";
import { PAYROLL_RULES } from "../config/payrollRules.js";
import Employee from "../models/Employee.js";
import Exit from "../models/Exit.js";
import Payslip from "../models/Payslip.js";
import Salary from "../models/Salary.js";
import PayAccount from "../models/PayAccount.js";
import { PAYROLL_EXPORTS } from "../services/payrollExports.js";
import { calculateSlips, makePayslips, outdatedDrafts, payrollPeople } from "../services/payslipRun.js";
import { createPayslipPdf } from "../services/payslipPdf.js";
import { HttpError, handle } from "../utils/http.js";
import { readPayment } from "../utils/payment.js";
import { addDays, isValidMonth, todayIST } from "../utils/dates.js";
import {
  assertObjectId,
  employeeSnapshot,
  findScopedEmployee,
  isHQ,
  siteFilter,
  toEmployeeFilter,
} from "../utils/scope.js";

const amount = (value, label) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new HttpError(400, `${label} must be zero or more`);
  }
  return Math.round(value);
};

const requireMonth = (month) => {
  if (!isValidMonth(month)) throw new HttpError(400, "Month must be in YYYY-MM format");
  return month;
};

// Site HR and Accounts see payslips only once HQ has finalized them.
const visibleTo = (admin) =>
  isHQ(admin) ? {} : { status: { $in: ["FINALIZED", "PAID"] } };

// ---- Salary structures ----

export const getSalaries = handle(async (req, res) => {
  const employees = await Employee.find({
    isActive: true,
    status: "APPROVED",
    ...toEmployeeFilter(siteFilter(req.admin, req.query)),
  })
    .select("employeeId personalDetails.name employmentDetails")
    .sort({ employeeId: 1 });

  const salaries = await Salary.find({ employee: { $in: employees.map((e) => e._id) } });
  const byEmployee = new Map(salaries.map((s) => [String(s.employee), s]));

  res.json({
    success: true,
    salaries: employees.map((employee) => ({
      ...employeeSnapshot(employee),
      designation: employee.employmentDetails.designation || "",
      salary: byEmployee.get(String(employee._id)) || null,
    })),
  });
});

export const saveSalary = handle(async (req, res) => {
  const employee = await findScopedEmployee(req.admin, req.params.employeeId);
  const { basic, hra = 0, otherAllowances = 0, professionalTax = 0 } = req.body;

  const values = {
    basic: amount(basic, "Basic salary"),
    hra: amount(hra, "HRA"),
    otherAllowances: amount(otherAllowances, "Other allowances"),
    professionalTax: amount(professionalTax, "Professional tax"),
    pfEnabled: req.body.pfEnabled === true,
    esiEnabled: req.body.esiEnabled === true,
    updatedBy: req.admin._id,
  };
  if (values.basic === 0) throw new HttpError(400, "Basic salary must be more than zero");

  const salary = await Salary.findOneAndUpdate({ employee: employee._id }, values, {
    returnDocument: "after",
    upsert: true,
    runValidators: true,
    setDefaultsOnInsert: true,
  });

  res.json({ success: true, message: "Salary saved", salary });
});

// ---- Bank, PF and ESI numbers ----

const ACCOUNT_FIELDS = ["accountHolder", "accountNumber", "ifsc", "bankName", "uan", "esiNumber"];

export const getPayAccounts = handle(async (req, res) => {
  const employees = await Employee.find({
    isActive: true,
    status: "APPROVED",
    ...toEmployeeFilter(siteFilter(req.admin, req.query)),
  })
    .select("employeeId personalDetails.name employmentDetails")
    .sort({ employeeId: 1 });

  const accounts = await PayAccount.find({ employee: { $in: employees.map((e) => e._id) } });
  const byEmployee = new Map(accounts.map((account) => [String(account.employee), account]));

  res.json({
    success: true,
    accounts: employees.map((employee) => ({
      ...employeeSnapshot(employee),
      account: byEmployee.get(String(employee._id)) || null,
    })),
  });
});

export const savePayAccount = handle(async (req, res) => {
  const employee = await findScopedEmployee(req.admin, req.params.employeeId);
  const values = Object.fromEntries(
    ACCOUNT_FIELDS.map((key) => {
      const value = req.body[key] ?? "";
      if (typeof value !== "string") throw new HttpError(400, "Please enter the details as text");
      // Spaces and dashes are often typed inside these numbers.
      return [key, ["accountHolder", "bankName"].includes(key) ? value.trim() : value.replace(/[\s-]/g, "").toUpperCase()];
    })
  );
  if (Boolean(values.accountNumber) !== Boolean(values.ifsc)) {
    throw new HttpError(400, "Enter the account number and the IFSC together");
  }

  // One number belongs to one person; a shared one is nearly always a typing
  // mistake, or a salary going to the wrong account.
  for (const [key, label] of [["accountNumber", "bank account"], ["uan", "UAN"], ["esiNumber", "ESI number"]]) {
    const other =
      values[key] && (await PayAccount.findOne({ [key]: values[key], employee: { $ne: employee._id } }));
    if (other) {
      const owner = await Employee.findById(other.employee).select("employeeId personalDetails.name");
      throw new HttpError(
        409,
        `This ${label} is already saved for ${owner?.personalDetails?.name || "another employee"} (${owner?.employeeId || "—"})`
      );
    }
  }

  const account =
    (await PayAccount.findOne({ employee: employee._id })) || new PayAccount({ employee: employee._id });
  account.set({ ...values, updatedBy: req.admin._id });
  await account.save();

  res.json({ success: true, message: "Pay details saved", account });
});

// Figures for the bank, PF, ESI and salary register sheets.
export const exportPayroll = handle(async (req, res) => {
  const month = requireMonth(req.query.month);
  const type = String(req.query.type);
  const sheet = Object.hasOwn(PAYROLL_EXPORTS, type) && PAYROLL_EXPORTS[type];
  if (!sheet) throw new HttpError(400, "Unknown export");

  const slips = await Payslip.find({
    ...siteFilter(req.admin, req.query),
    month,
    status: { $in: ["FINALIZED", "PAID"] },
  })
    .sort({ company: 1, employeeName: 1 })
    .lean();
  const wanted = slips.filter(sheet.wanted);
  const accounts = await PayAccount.find({
    employee: { $in: wanted.map((slip) => slip.employee) },
  }).lean();
  const byEmployee = new Map(accounts.map((account) => [String(account.employee), account]));

  // Remembered, so Payroll can show that the bank sheet was made.
  if (type === "bank") {
    const inSheet = wanted.filter((slip) => {
      const account = byEmployee.get(String(slip.employee));
      return account?.accountNumber && account?.ifsc;
    });
    await Payslip.updateMany(
      { _id: { $in: inSheet.map((slip) => slip._id) } },
      { bankSheetAt: new Date() },
      { timestamps: false }
    );
  }

  res.json({
    success: true,
    month,
    finalized: slips.length,
    ...sheet.build(
      wanted.map((slip) => ({ slip, account: byEmployee.get(String(slip.employee)) })),
      month
    ),
  });
});

// Everyone Accounts has to pay now: finalized salaries and locked settlements,
// with the bank details, and what was paid lately.
export const getToPay = handle(async (req, res) => {
  const scope = siteFilter(req.admin, req.query);
  const since = new Date(`${addDays(todayIST(), -45)}T00:00:00+05:30`);
  const slipFields =
    "employee employeeId employeeName company clientSite month netPay overtimePay fines recoveries bankSheetAt paidAt paymentMode paymentReference exit";
  const exitFields =
    "employee employeeId employeeName company clientSite lastWorkingDay netAmount settledAt paidAt paymentMode paymentReference";

  const [slips, exits, paidSlips, paidExits, waiting] = await Promise.all([
    Payslip.find({ ...scope, status: "FINALIZED", exit: null }).select(slipFields).sort({ month: 1, employeeName: 1 }).lean(),
    Exit.find({ ...scope, status: "SETTLED" }).select(exitFields).sort({ settledAt: 1 }).lean(),
    // A salary paid with a settlement is shown there.
    Payslip.find({ ...scope, status: "PAID", exit: null, paidAt: { $gte: since } })
      .select(slipFields).populate("paidBy", "name").sort({ paidAt: -1, employeeName: 1 }).lean(),
    Exit.find({ ...scope, status: "PAID", paidAt: { $gte: since } })
      .select(exitFields).populate("paidBy", "name").sort({ paidAt: -1 }).lean(),
    Payslip.countDocuments({ ...scope, status: "DRAFT", month: { $lt: todayIST().slice(0, 7) } }),
  ]);
  const accounts = await PayAccount.find({
    employee: { $in: [...slips, ...exits].map((item) => item.employee) },
  }).lean();
  const accountOf = new Map(accounts.map((account) => [String(account.employee), account]));
  const bank = ({ employee }) => {
    const { accountHolder = "", accountNumber = "", ifsc = "", bankName = "" } = accountOf.get(String(employee)) || {};
    return { accountHolder, accountNumber, ifsc, bankName };
  };
  const salary = (slip) => ({ ...slip, type: "SALARY", amount: slip.netPay });
  const settlement = (exit) => ({ ...exit, type: "SETTLEMENT", amount: exit.netAmount });

  res.json({
    success: true,
    toPay: [...slips.map(salary), ...exits.map(settlement)].map((item) => ({ ...item, bank: bank(item) })),
    paid: [...paidSlips.map(salary), ...paidExits.map(settlement)].sort((a, b) => b.paidAt - a.paidAt),
    waiting, // drafts HQ still has to finalize
  });
});

// ---- Payslips ----

export const getPayslips = handle(async (req, res) => {
  const month = requireMonth(req.query.month);
  const payslips = await Payslip.find({
    ...siteFilter(req.admin, req.query),
    ...visibleTo(req.admin),
    month,
  }).sort({ employeeName: 1 });

  res.json({
    success: true,
    month,
    totalNetPay: payslips.reduce((total, slip) => total + slip.netPay, 0),
    payslips,
  });
});

// Create or refresh DRAFT payslips.
export const generatePayslips = handle(async (req, res) => {
  const month = requireMonth(req.body.month);
  if (month > todayIST().slice(0, 7)) {
    throw new HttpError(400, "Payroll cannot be generated for a future month");
  }

  const employees = await payrollPeople(month, toEmployeeFilter(siteFilter(req.admin, req.body)));
  const { generated, missingSalary, locked } = await makePayslips(month, employees, req.admin._id);

  res.json({
    success: true,
    message: `${generated} payslip(s) generated`,
    generated,
    missingSalary,
    locked,
  });
});

export const updatePayslip = handle(async (req, res) => {
  assertObjectId(req.params.id);
  const slip = await Payslip.findOne({ _id: req.params.id, status: "DRAFT" });
  if (!slip) throw new HttpError(409, "Only draft payslips can be edited");

  const { bonus = slip.bonus, otherDeductions = slip.otherDeductions, remarks } = req.body;
  // Worked out again with the new amounts, because they change how much of a
  // fine or advance still fits this month.
  const [person] = await calculateSlips(slip.month, await Employee.find({ _id: slip.employee }), {
    bonus: amount(bonus, "Bonus"),
    otherDeductions: amount(otherDeductions, "Other deductions"),
  });
  if (!person?.pay) throw new HttpError(409, "Set the salary of this employee first");
  if (person.pay.netPay < 0) {
    throw new HttpError(400, "Deductions cannot be more than the earnings");
  }

  slip.set(person.pay);
  if (remarks !== undefined) slip.remarks = String(remarks);
  await slip.save();

  res.json({ success: true, message: "Payslip updated", payslip: slip });
});

const PF_LIMIT_CHANGED = PAYROLL_RULES.pfWageLimits[0].from.slice(0, 7);

// DRAFT -> FINALIZED -> PAID. A finalized payslip can go back to draft; a paid
// one is locked.
const TRANSITIONS = {
  FINALIZED: { from: "DRAFT" },
  PAID: { from: "FINALIZED" },
  DRAFT: { from: "FINALIZED" },
};

export const setPayslipStatus = handle(async (req, res) => {
  const { ids, status } = req.body;
  const transition = Object.hasOwn(TRANSITIONS, String(status)) && TRANSITIONS[status];

  if (!transition) throw new HttpError(400, "Invalid payslip status");
  if (!isHQ(req.admin) && status !== "PAID") {
    throw new HttpError(403, "Accounts can only mark salaries as paid");
  }
  if (!Array.isArray(ids) || !ids.length || !ids.every((id) => mongoose.isValidObjectId(id))) {
    throw new HttpError(400, "Select at least one payslip");
  }

  // A salary in a final settlement is reopened and paid there.
  const filter = { _id: { $in: ids }, status: transition.from, exit: null };
  if (status === "FINALIZED") {
    filter.netPay = { $gte: 0 };

    // Drafts made before the PF limit changed still carry the old, lower PF.
    const outdated = await Payslip.countDocuments({
      ...filter,
      month: { $gte: PF_LIMIT_CHANGED },
      pf: { $gt: 0 },
      pfWages: { $exists: false },
    });
    if (outdated) {
      throw new HttpError(
        409,
        `${outdated} payslip(s) use the old PF limit. Choose Recalculate drafts, then finalize.`
      );
    }
  }

  if (status === "FINALIZED") {
    const names = await outdatedDrafts(await Payslip.find(filter).lean());
    if (names.length) {
      throw new HttpError(
        409,
        `Attendance, leave, salary, overtime or deductions changed for ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` and ${names.length - 3} more` : ""} after the drafts were made. Choose Recalculate drafts, then finalize.`
      );
    }
  }

  const changes = {
    FINALIZED: () => ({ finalizedBy: req.admin._id, finalizedAt: new Date() }),
    PAID: () => readPayment(req),
    // The private link in a message sent earlier stops working too.
    DRAFT: () => ({
      finalizedBy: null, finalizedAt: null, bankSheetAt: null, messagedAt: null,
      $unset: { shareToken: 1, shareUntil: 1 },
    }),
  }[status]();

  const result = await Payslip.updateMany(filter, { ...changes, status });

  res.json({
    success: true,
    message:
      result.modifiedCount < ids.length
        ? `${result.modifiedCount} of ${ids.length} payslip(s) updated. Salaries in a final settlement are handled in Exits & Settlement.`
        : `${result.modifiedCount} payslip(s) updated`,
    updated: result.modifiedCount,
  });
});

export const downloadPayslip = handle(async (req, res) => {
  assertObjectId(req.params.id);
  const slip = await Payslip.findOne({
    ...siteFilter(req.admin),
    ...visibleTo(req.admin),
    _id: req.params.id,
  }).lean();
  if (!slip) throw new HttpError(404, "Payslip not found");

  const pdf = await createPayslipPdf(slip);
  const safeId = slip.employeeId.replace(/[^\w-]/g, "_");
  res.type("pdf").attachment(`Payslip-${safeId}-${slip.month}.pdf`).send(pdf);
});
