import { PAYROLL_RULES, pfWagesFor } from "../config/payrollRules.js";
import { shareOut } from "./deductionService.js";
import { dayValue, leaveDates } from "./leaveDays.js";

// Payslips made before a line existed do not have it.
const sum = (...values) => values.reduce((total, value) => total + (value || 0), 0);

// Totals from the earning and deduction lines of a payslip.
export const withTotals = (slip) => {
  const grossEarnings = sum(slip.basic, slip.hra, slip.otherAllowances, slip.overtimePay, slip.bonus);
  const totalDeductions = sum(slip.pf, slip.esi, slip.professionalTax, slip.fines, slip.recoveries, slip.otherDeductions);
  return { ...slip, grossEarnings, totalDeductions, netPay: grossEarnings - totalDeductions };
};

/**
 * Work out one month's pay.
 *
 * Pay is monthly salary x paid days / days in the month. Present days, weekly
 * offs and approved paid leave count in full and half days as half. Absent,
 * unpaid-leave and unmarked days are not paid. Approved half-day leave pays the
 * other half of a half day.
 *
 * @param month       YYYY-MM, because the PF limit depends on it
 * @param salary      salary structure
 * @param records     attendance for the month: [{ attendanceDate, status }]
 * @param paidLeaves  approved leave, excluding UNPAID
 * @param due         fines and recoveries due by this month: [{ deduction, kind, label, due }]
 */
export const calculatePay = ({
  month,
  salary,
  records,
  paidLeaves,
  daysInMonth,
  bonus = 0,
  otherDeductions = 0,
  overtimeHours = 0,
  overtimePay = 0,
  due = [],
  rules = PAYROLL_RULES,
}) => {
  const count = (status) => records.filter((r) => r.status === status).length;

  // Part of a day that approved paid leave covers
  const covered = (date) => {
    const leave = paidLeaves.find((item) => item.startDate <= date && date <= item.endDate);
    if (!leave) return 0;
    // A day off inside a leave does not use the balance, and is paid all the same.
    return leaveDates(leave).includes(date) ? dayValue(leave) : 1;
  };
  const datesWith = (status) => records.filter((r) => r.status === status).map((r) => r.attendanceDate);
  const leaveDays = datesWith("LEAVE");
  const paidOnLeave = sum(...leaveDays.map(covered));
  const paidLeaveDays = paidOnLeave + sum(...datesWith("HALF_DAY").map((date) => covered(date) && 0.5));

  const presentDays = count("PRESENT");
  const halfDays = count("HALF_DAY");
  const weeklyOffs = count("WEEKLY_OFF");
  const paidDays = presentDays + halfDays * 0.5 + weeklyOffs + paidLeaveDays;

  const earned = (value) => Math.round(((value || 0) * paidDays) / daysInMonth);
  const basic = earned(salary.basic);
  const hra = earned(salary.hra);
  const otherAllowances = earned(salary.otherAllowances);
  const earnedGross = basic + hra + otherAllowances;
  const monthlyGross = sum(salary.basic, salary.hra || 0, salary.otherAllowances || 0);

  const pfWages = salary.pfEnabled ? pfWagesFor(basic, month, rules) : 0;
  const pf = Math.round(pfWages * rules.pfRate);
  const esi =
    salary.esiEnabled && monthlyGross <= rules.esiGrossLimit
      ? Math.ceil((earnedGross + (rules.esiOnOvertime ? overtimePay : 0)) * rules.esiRate)
      : 0;
  // Never let a fixed tax push a very short month below zero.
  const professionalTax = Math.min(
    salary.professionalTax || 0,
    Math.max(0, earnedGross - pf - esi)
  );

  // What does not fit under the legal limit stays due for the next month.
  const room =
    (earnedGross + overtimePay) * rules.deductionLimit - pf - esi - professionalTax - otherDeductions;
  const deductionItems = shareOut(due, room);
  const taken = (isFine) =>
    sum(...deductionItems.filter((item) => (item.kind === "FINE") === isFine).map((item) => item.amount));

  return withTotals({
    daysInMonth,
    presentDays,
    halfDays,
    weeklyOffs,
    paidLeaveDays,
    unpaidLeaveDays: leaveDays.length - paidOnLeave,
    absentDays: count("ABSENT"),
    unmarkedDays: daysInMonth - records.length,
    paidDays,
    monthlyGross,
    basic,
    hra,
    otherAllowances,
    overtimeHours,
    overtimePay,
    bonus,
    pfWages,
    pf,
    esi,
    professionalTax,
    fines: taken(true),
    recoveries: taken(false),
    deductionItems,
    otherDeductions,
  });
};
