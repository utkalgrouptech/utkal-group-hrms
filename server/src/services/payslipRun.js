// Works out payslips from the records. Used by Payroll, by the automatic drafts
// at the start of a month, and to check drafts before they are finalized.
import Attendance from "../models/Attendance.js";
import Deduction from "../models/Deduction.js";
import Employee from "../models/Employee.js";
import Leave from "../models/Leave.js";
import Overtime from "../models/Overtime.js";
import Payslip from "../models/Payslip.js";
import { getPolicy } from "../models/Policy.js";
import Salary from "../models/Salary.js";
import { addDays, daysInMonth, todayIST } from "../utils/dates.js";
import { employeeSnapshot } from "../utils/scope.js";
import { deductionLabel, dueIn, takenAmounts } from "./deductionService.js";
import { overtimePay, overtimeRate } from "./overtimeService.js";
import { calculatePay } from "./payrollService.js";

// Everyone who gets a payslip for a month, also people who left during it.
export const payrollPeople = (month, employeeFilter = {}) =>
  Employee.find({
    status: "APPROVED",
    ...employeeFilter,
    $or: [{ isActive: true }, { deactivatedAt: { $gte: new Date(`${month}-01T00:00:00+05:30`) } }],
  });

/** One entry per employee: { employee, snapshot, current, pay }. `pay` is null without a salary. `changes`
 * replaces the bonus and other deductions of the saved payslip. */
export const calculateSlips = async (month, employees, changes = {}) => {
  const ids = employees.map((employee) => employee._id);
  const start = `${month}-01`;
  const end = `${month}-${daysInMonth(month)}`;
  const mine = { employee: { $in: ids } };

  const [salaries, attendance, leaves, existing, overtime, deductions, policy] = await Promise.all([
    Salary.find(mine).lean(),
    Attendance.find({ ...mine, attendanceDate: { $gte: start, $lte: end } })
      .select("employee attendanceDate status")
      .lean(),
    Leave.find({
      ...mine,
      status: "APPROVED",
      type: { $ne: "UNPAID" },
      startDate: { $lte: end },
      endDate: { $gte: start },
    }).lean(),
    Payslip.find({ ...mine, month }).lean(),
    Overtime.find({ ...mine, status: "APPROVED", date: { $gte: start, $lte: end } }).lean(),
    Deduction.find({ ...mine, status: "APPROVED", startMonth: { $lte: month } })
      .sort({ startMonth: 1, createdAt: 1 })
      .lean(),
    getPolicy(),
  ]);
  const elsewhere = await takenAmounts(
    deductions.map(({ _id }) => _id),
    { month: { $ne: month } }
  );

  const group = (list) => {
    const map = new Map();
    list.forEach((item) => {
      const key = String(item.employee);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    });
    return (id) => map.get(String(id)) || [];
  };
  const [salaryOf, recordsOf, leavesOf, slipOf, overtimeOf, deductionsOf] = [
    salaries, attendance, leaves, existing, overtime, deductions,
  ].map(group);

  return employees.map((employee) => {
    const [salary] = salaryOf(employee._id);
    const [current] = slipOf(employee._id);
    const extra = overtimeOf(employee._id);
    const rate = overtimeRate(salary, month, policy);

    return {
      employee,
      snapshot: employeeSnapshot(employee),
      current,
      pay: salary
        ? calculatePay({
            month,
            salary,
            records: recordsOf(employee._id),
            paidLeaves: leavesOf(employee._id),
            daysInMonth: daysInMonth(month),
            bonus: changes.bonus ?? current?.bonus ?? 0,
            otherDeductions: changes.otherDeductions ?? current?.otherDeductions ?? 0,
            overtimeHours: extra.reduce((sum, item) => sum + item.hours, 0),
            overtimePay: overtimePay(extra, rate),
            due: deductionsOf(employee._id).map((item) => ({
              deduction: item._id,
              kind: item.kind,
              label: deductionLabel(item),
              due: dueIn(item, month, elsewhere.get(String(item._id))),
            })),
          })
        : null,
    };
  });
};

// Creates or refreshes draft payslips. Finalized and paid ones are left alone,
// and bonus, other deductions and remarks already entered are kept.
export const makePayslips = async (month, employees, adminId = null) => {
  const missingSalary = [];
  const locked = [];
  const operations = [];

  for (const { employee, snapshot, current, pay } of await calculateSlips(month, employees)) {
    const label = `${snapshot.employeeName} (${snapshot.employeeId})`;
    if (current && current.status !== "DRAFT") {
      locked.push(label);
    } else if (!pay) {
      missingSalary.push(label);
    } else {
      operations.push({
        updateOne: {
          // If it was finalized meanwhile, this no longer matches and the unique
          // index rejects the upsert instead of overwriting it.
          filter: { employee: employee._id, month, status: "DRAFT" },
          update: {
            $set: {
              ...snapshot,
              ...pay,
              designation: employee.employmentDetails.designation || "",
              generatedBy: adminId,
            },
          },
          upsert: true,
        },
      });
    }
  }

  if (operations.length) await Payslip.bulkWrite(operations);
  return { generated: operations.length, missingSalary, locked };
};

const same = (slip, pay) =>
  Object.entries(pay).every(([key, value]) =>
    key === "deductionItems"
      ? JSON.stringify((slip[key] || []).map((item) => [String(item.deduction), item.amount])) ===
        JSON.stringify(value.map((item) => [String(item.deduction), item.amount]))
      : (slip[key] || 0) === value
  );

// Drafts whose attendance, leave, salary, overtime or deductions changed after
// they were made. Returns the names.
export const outdatedDrafts = async (slips) => {
  const names = [];
  for (const month of new Set(slips.map((slip) => slip.month))) {
    const ids = slips.filter((slip) => slip.month === month).map((slip) => slip.employee);
    const people = await payrollPeople(month, { _id: { $in: ids } });
    for (const { current, pay } of await calculateSlips(month, people)) {
      if (current?.status === "DRAFT" && pay && !same(current, pay)) names.push(current.employeeName);
    }
  }
  return names;
};

// Makes last month's drafts once, when nobody has made any yet.
export const makeMonthlyDrafts = async () => {
  if (!(await getPolicy()).autoPayslips) return;
  const month = addDays(`${todayIST().slice(0, 7)}-01`, -1).slice(0, 7);
  if (await Payslip.exists({ month })) return;
  const people = await payrollPeople(month);
  const { generated } = await makePayslips(month, people);
  if (generated) console.log(`Draft payslips for ${month}: ${generated}`);
};
