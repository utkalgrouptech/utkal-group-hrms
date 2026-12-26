import { daysInMonth } from "../utils/dates.js";

// Statutory deduction rates. Confirm these with the group's accountant before
// running real payroll: they change by law and are switched on per employee.
export const PAYROLL_RULES = {
  pfRate: 0.12, // employee share of provident fund, on earned basic
  // Monthly basic above the limit is ignored for PF. The newest limit is first,
  // with the day it started (S.O. 5109(E) of 17 September 2026).
  pfWageLimits: [
    { from: "2026-09-17", limit: 25000 },
    { from: "", limit: 15000 },
  ],
  epsRate: 0.0833, // part of the employer's PF share that goes to the pension fund
  esiRate: 0.0075, // employee share of ESI, on earned gross
  esiEmployerRate: 0.0325, // employer share of ESI, on earned gross
  // The Code on Social Security leaves overtime out of ESI wages; before
  // 21 November 2025 it was counted. The accountant should confirm this.
  esiOnOvertime: false,
  // The Code on Wages: all deductions of a month together, and fines alone, may
  // not be more than this part of the month's wages.
  deductionLimit: 0.5,
  fineLimit: 0.03,
  esiGrossLimit: 21000, // no ESI when the monthly gross salary is above this
};

// The part of a month's earned basic that counts for PF. A month in which the
// limit changes is worked out in two parts, by days, as the EPFO asks.
export const pfWagesFor = (basic, month, rules = PAYROLL_RULES) => {
  const days = daysInMonth(month);
  const limitOn = (day) => {
    const date = `${month}-${String(day).padStart(2, "0")}`;
    return rules.pfWageLimits.find(({ from }) => from <= date).limit;
  };
  let wages = 0;
  for (let day = 1; day <= days; day += 1) wages += Math.min(basic, limitOn(day)) / days;
  return Math.round(wages);
};
