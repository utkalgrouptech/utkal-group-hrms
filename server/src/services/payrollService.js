import { PAYROLL_RULES, pfWagesFor } from "../config/payrollRules.js";

const sum = (...values) => values.reduce((total, value) => total + value, 0);

// Totals from the earning and deduction lines of a payslip.
export const withTotals = (slip) => {
  const grossEarnings = sum(slip.basic, slip.hra, slip.otherAllowances, slip.bonus);
  const totalDeductions = sum(slip.pf, slip.esi, slip.professionalTax, slip.otherDeductions);
  return { ...slip, grossEarnings, totalDeductions, netPay: grossEarnings - totalDeductions };
};

/**
 * Work out one month's pay.
 *
 * Pay is monthly salary x paid days / days in the month. Present days, weekly
 * offs and approved paid leave count in full and half days as half. Absent,
 * unpaid-leave and unmarked days are not paid.
 *
 * @param month       YYYY-MM, because the PF limit depends on it
 * @param salary      salary structure
 * @param records     attendance for the month: [{ attendanceDate, status }]
 * @param paidLeaves  approved leave, excluding UNPAID: [{ startDate, endDate }]
 */
export const calculatePay = ({
  month,
  salary,
  records,
  paidLeaves,
  daysInMonth,
  bonus = 0,
  otherDeductions = 0,
  rules = PAYROLL_RULES,
}) => {
  const count = (status) => records.filter((r) => r.status === status).length;

  const leaveDates = records
    .filter((r) => r.status === "LEAVE")
    .map((r) => r.attendanceDate);
  const paidLeaveDays = leaveDates.filter((date) =>
    paidLeaves.some((leave) => leave.startDate <= date && date <= leave.endDate)
  ).length;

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
      ? Math.ceil(earnedGross * rules.esiRate)
      : 0;
  // Never let a fixed tax push a very short month below zero.
  const professionalTax = Math.min(
    salary.professionalTax || 0,
    Math.max(0, earnedGross - pf - esi)
  );

  return withTotals({
    daysInMonth,
    presentDays,
    halfDays,
    weeklyOffs,
    paidLeaveDays,
    unpaidLeaveDays: leaveDates.length - paidLeaveDays,
    absentDays: count("ABSENT"),
    unmarkedDays: daysInMonth - records.length,
    paidDays,
    monthlyGross,
    basic,
    hra,
    otherAllowances,
    bonus,
    pfWages,
    pf,
    esi,
    professionalTax,
    otherDeductions,
  });
};
