// Exits and final settlements. HQ only.
import Attendance from "../models/Attendance.js";
import Deduction from "../models/Deduction.js";
import Duty from "../models/Duty.js";
import Employee from "../models/Employee.js";
import Exit, { CLEARANCE, EXIT_TYPES, PAYMENTS, RECOVERIES } from "../models/Exit.js";
import Leave from "../models/Leave.js";
import Payslip from "../models/Payslip.js";
import { getPolicy } from "../models/Policy.js";
import Salary from "../models/Salary.js";
import { stillOwed } from "../services/deductionService.js";
import { addHistory } from "../services/employeeHistory.js";
import {
  closeDueExits,
  endOfService,
  serviceYears,
  settlementTotals,
} from "../services/exitService.js";
import { leaveBalance } from "../services/leaveBalance.js";
import { createSettlementPdf } from "../services/settlementPdf.js";
import { HttpError, handle } from "../utils/http.js";
import { readPayment } from "../utils/payment.js";
import { isValidDate, joiningDate, todayIST } from "../utils/dates.js";
import { assertObjectId, employeeSnapshot, isHQ, siteFilter, toEmployeeFilter } from "../utils/scope.js";

const showDate = (day) => day.split("-").reverse().join("-");
const typeLabel = (type) =>
  type.charAt(0) + type.slice(1).toLowerCase().replaceAll("_", " ");

const findExit = async (id) => {
  assertObjectId(id);
  const exit = await Exit.findById(id);
  if (!exit) throw new HttpError(404, "Exit not found");
  return exit;
};

// Finalized payslips not paid yet are paid with the settlement.
const unpaidSlips = (exit) =>
  Payslip.find({ employee: exit.employee, status: { $in: ["DRAFT", "FINALIZED"] } })
    .select("month status netPay")
    .sort({ month: 1 })
    .lean();

// Everything HQ needs to see before settling.
const settlementFacts = async (exit) => {
  const year = exit.lastWorkingDay.slice(0, 4);
  const lastMonth = exit.lastWorkingDay.slice(0, 7);

  const [slips, lastSlip, salary, owed, leaves, policy] = await Promise.all([
    exit.status === "OPEN" ? unpaidSlips(exit) : [],
    Payslip.exists({ employee: exit.employee, month: lastMonth }),
    Salary.findOne({ employee: exit.employee }).lean(),
    exit.status === "OPEN" ? stillOwed(exit.employee) : [],
    Leave.find({
      employee: exit.employee,
      status: { $in: ["PENDING", "APPROVED"] },
      startDate: { $lte: `${year}-12-31` },
      endDate: { $gte: `${year}-01-01` },
    }).lean(),
    getPolicy(),
  ]);

  const service = serviceYears(exit.joinedOn, exit.lastWorkingDay);
  const due = slips.filter((slip) => slip.status === "FINALIZED");
  const salaries =
    exit.status === "OPEN" ? due.map(({ month, netPay }) => ({ month, netPay })) : exit.salaries;

  return {
    salaries,
    totals: settlementTotals(
      exit,
      salaries.reduce((sum, slip) => sum + slip.netPay, 0)
    ),
    draftMonths: slips.filter((slip) => slip.status === "DRAFT").map((slip) => slip.month),
    lastPayslipMissing: !lastSlip,
    lastMonth,
    unusedLeave: Math.max(
      0,
      leaveBalance({
        joined: exit.joinedOn,
        left: exit.lastWorkingDay,
        leaves,
        month: lastMonth,
        policy,
      }).available
    ),
    service,
    basic: salary?.basic || 0,
    // Advances, fines and the like not taken from a salary yet
    owed,
    // The usual gratuity sum: 15 days of basic pay out of 26 for each year.
    gratuityGuide:
      service.years >= 5 && salary ? Math.round((salary.basic * 15 * service.rounded) / 26) : 0,
  };
};

export const getExits = handle(async (req, res) => {
  const filter = siteFilter(req.admin, req.query);
  if (req.query.status) filter.status = String(req.query.status);
  const [exits, activeEmployees] = await Promise.all([
    Exit.find(filter).sort({ lastWorkingDay: -1, createdAt: -1 }).lean(),
    Employee.countDocuments({
      ...toEmployeeFilter(siteFilter(req.admin, req.query)),
      isActive: true,
      status: "APPROVED",
    }),
  ]);

  // What an open settlement comes to so far. Null while a payslip is missing
  // or the person is still working.
  const open = exits.filter((exit) => exit.status === "OPEN");
  const slips = await Payslip.find({ employee: { $in: open.map((exit) => exit.employee) } })
    .select("employee month status netPay")
    .lean();
  for (const exit of open) {
    const mine = slips.filter((slip) => slip.employee.equals(exit.employee));
    const ready =
      exit.lastWorkingDay < todayIST() &&
      mine.some((slip) => slip.month === exit.lastWorkingDay.slice(0, 7)) &&
      mine.every((slip) => slip.status !== "DRAFT");
    const salary = mine
      .filter((slip) => slip.status === "FINALIZED")
      .reduce((sum, slip) => sum + slip.netPay, 0);
    exit.estimate = ready ? settlementTotals(exit, salary).netAmount : null;
  }

  res.json({ success: true, exits, activeEmployees });
});

export const getExit = handle(async (req, res) => {
  const exit = await findExit(req.params.id);
  res.json({ success: true, exit, facts: await settlementFacts(exit) });
});

export const recordExit = handle(async (req, res) => {
  const { employee: id, type, lastWorkingDay, reason = "" } = req.body;
  if (typeof id !== "string") throw new HttpError(400, "Please select an employee");
  assertObjectId(id);

  const employee = await Employee.findOne({ _id: id, status: "APPROVED" });
  if (!employee) throw new HttpError(404, "Approved employee not found");
  if (!EXIT_TYPES.includes(type)) throw new HttpError(400, "Please choose how they are leaving");
  if (!isValidDate(lastWorkingDay)) throw new HttpError(400, "Please choose the last working day");

  const joined = joiningDate(employee);
  if (lastWorkingDay < joined) {
    throw new HttpError(400, "The last working day cannot be before the joining date");
  }
  if (typeof reason !== "string" || !reason.trim()) {
    throw new HttpError(400, "Please enter a reason");
  }
  if (await Exit.exists({ employee: id, status: { $in: ["OPEN", "SETTLED"] } })) {
    throw new HttpError(409, "The exit of this employee is already recorded");
  }

  const worked = await Attendance.findOne({
    employee: id,
    attendanceDate: { $gt: lastWorkingDay },
    status: { $in: ["PRESENT", "HALF_DAY"] },
  }).sort({ attendanceDate: -1 });
  if (worked) {
    throw new HttpError(
      409,
      `They are marked at work on ${showDate(worked.attendanceDate)}. Choose that day or later, or correct the attendance.`
    );
  }
  const leave = await Leave.findOne({
    employee: id,
    status: { $in: ["PENDING", "APPROVED"] },
    endDate: { $gt: lastWorkingDay },
  });
  if (leave) {
    throw new HttpError(
      409,
      `They have leave until ${showDate(leave.endDate)}, after the last working day. Cancel it in Leaves first.`
    );
  }

  const exit = await Exit.create({
    ...employeeSnapshot(employee),
    designation: employee.employmentDetails.designation || "",
    joinedOn: joined,
    type,
    lastWorkingDay,
    reason,
    wasActive: employee.isActive,
    recordedBy: req.admin._id,
  });

  addHistory(employee, req.admin, {
    type: "EXIT",
    date: lastWorkingDay,
    note: `${typeLabel(type)}: ${reason.trim()}`,
  });
  await employee.save();
  await Duty.deleteMany({ employee: id, date: { $gt: lastWorkingDay } });
  await closeDueExits();

  res.status(201).json({ success: true, message: "Exit recorded", exit });
});

export const updateExit = handle(async (req, res) => {
  const exit = await findExit(req.params.id);
  if (exit.status !== "OPEN") {
    throw new HttpError(409, "This settlement is locked. Reopen it to make changes.");
  }

  for (const key of [...PAYMENTS, ...RECOVERIES]) {
    if (req.body[key] === undefined) continue;
    if (!Number.isFinite(req.body[key]) || req.body[key] < 0) {
      throw new HttpError(400, "Amounts must be zero or more");
    }
    exit[key] = Math.round(req.body[key]);
  }
  for (const key of CLEARANCE) {
    if (typeof req.body.clearance?.[key] === "boolean") {
      exit.clearance[key] = req.body.clearance[key];
    }
  }
  if (req.body.remarks !== undefined) exit.remarks = String(req.body.remarks);
  await exit.save();

  res.json({ success: true, message: "Settlement saved", exit, facts: await settlementFacts(exit) });
});

const settle = async (exit, admin) => {
  if (exit.lastWorkingDay > todayIST()) {
    throw new HttpError(409, "Settle this after the last working day");
  }
  if (!CLEARANCE.every((key) => exit.clearance[key])) {
    throw new HttpError(409, "Complete the clearance list first");
  }
  const slips = await unpaidSlips(exit);
  const drafts = slips.filter((slip) => slip.status === "DRAFT").map((slip) => slip.month);
  if (drafts.length) {
    throw new HttpError(409, `Finalize the payslip for ${drafts.join(", ")} in Payroll first`);
  }

  exit.salaries = slips.map(({ month, netPay }) => ({ month, netPay }));
  const totals = settlementTotals(exit, slips.reduce((sum, slip) => sum + slip.netPay, 0));
  exit.set({
    salaryDue: totals.salaryDue,
    netAmount: totals.netAmount,
    status: "SETTLED",
    settledBy: admin._id,
    settledAt: new Date(),
  });
  await exit.save();

  await Payslip.updateMany(
    { _id: { $in: slips.map((slip) => slip._id) }, status: "FINALIZED" },
    { exit: exit._id }
  );
  // Whatever was still to be taken is settled here.
  await Deduction.updateMany(
    { employee: exit.employee, status: "APPROVED" },
    { status: "CLOSED", exit: exit._id }
  );
  await Employee.updateOne(
    { _id: exit.employee, isActive: true },
    {
      isActive: false,
      deactivatedAt: endOfService(exit.lastWorkingDay),
      deactivatedBy: admin._id,
    }
  );
};

const cancel = async (exit, admin) => {
  exit.status = "CANCELLED";
  await exit.save();

  const employee = await Employee.findById(exit.employee);
  if (!employee) return;
  if (exit.wasActive) {
    employee.set({ isActive: true, deactivatedAt: null, deactivatedBy: null });
  }
  addHistory(employee, admin, { type: "EXIT_CANCELLED", date: todayIST() });
  await employee.save();
};

export const setExitStatus = handle(async (req, res) => {
  const exit = await findExit(req.params.id);
  const { status } = req.body;
  const move = `${exit.status}>${status}`;
  if (!isHQ(req.admin) && status !== "PAID") {
    throw new HttpError(403, "Accounts can only mark a settlement as paid");
  }

  if (move === "OPEN>SETTLED") {
    await settle(exit, req.admin);
  } else if (move === "SETTLED>OPEN") {
    exit.set({ status: "OPEN", salaries: [], salaryDue: 0, netAmount: 0, settledBy: null, settledAt: null });
    await exit.save();
    await Payslip.updateMany({ exit: exit._id, status: "FINALIZED" }, { exit: null });
    await Deduction.updateMany({ exit: exit._id, status: "CLOSED" }, { status: "APPROVED", exit: null });
  } else if (move === "SETTLED>PAID") {
    const payment = readPayment(req);
    exit.set({ status: "PAID", ...payment });
    await exit.save();
    await Payslip.updateMany(
      { exit: exit._id, status: "FINALIZED" },
      { status: "PAID", ...payment }
    );
  } else if (move === "OPEN>CANCELLED") {
    await cancel(exit, req.admin);
  } else {
    throw new HttpError(409, "This step is not possible now. Refresh and try again.");
  }

  const message = {
    SETTLED: "Settlement locked",
    OPEN: "Settlement reopened",
    PAID: "Marked as paid",
    CANCELLED: "Exit cancelled",
  }[status];
  res.json({ success: true, message, exit, facts: await settlementFacts(exit) });
});

export const downloadSettlement = handle(async (req, res) => {
  const exit = await findExit(req.params.id);
  if (exit.status === "CANCELLED") throw new HttpError(409, "This exit was cancelled");
  if (exit.status === "OPEN" && !isHQ(req.admin)) throw new HttpError(409, "HQ has not finished this settlement yet");

  const pdf = await createSettlementPdf(exit.toObject(), await settlementFacts(exit));
  const safeId = exit.employeeId.replace(/[^\w-]/g, "_");
  res.type("pdf").attachment(`Final-settlement-${safeId}.pdf`).send(pdf);
});
