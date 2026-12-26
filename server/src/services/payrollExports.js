import { companyName } from "../config/companies.js";
import { PAYROLL_RULES } from "../config/payrollRules.js";

// Sheets for the bank and the accountant. Each builds { columns, rows, missing }
// from [{ slip, account }]; `missing` lists people whose details are incomplete.
const label = (slip) => `${slip.employeeName} (${slip.employeeId})`;
const person = (slip) => [slip.employeeId, slip.employeeName, companyName(slip.company), slip.clientSite];
const PERSON = ["Employee ID", "Name", "Company", "Site"];

const bank = (items, month) => {
  const ready = items.filter(({ account }) => account?.accountNumber && account?.ifsc);
  return {
    columns: [...PERSON, "Account holder", "Account number", "IFSC", "Bank", "Amount", "Narration"],
    rows: ready.map(({ slip, account }) => [
      ...person(slip),
      account.accountHolder || slip.employeeName,
      account.accountNumber,
      account.ifsc,
      account.bankName,
      slip.netPay,
      `Salary ${month} ${slip.employeeId}`,
    ]),
    missing: items.filter((item) => !ready.includes(item)).map(({ slip }) => label(slip)),
  };
};

const pf = (items) => {
  const { pfRate, epsRate } = PAYROLL_RULES;
  const covered = items.filter(({ slip }) => slip.pf > 0);
  return {
    columns: [
      ...PERSON, "UAN", "Gross wages", "PF wages", "Employee share", "Employer pension share",
      "Employer PF share", "Days not paid",
    ],
    rows: covered.map(({ slip, account }) => {
      // Payslips made before the PF wages were kept all used the old limit.
      const wages = slip.pfWages ?? Math.min(slip.basic, 15000);
      const pension = Math.round(wages * epsRate);
      return [
        ...person(slip), account?.uan || "", slip.grossEarnings, wages, slip.pf, pension,
        Math.round(wages * pfRate) - pension, slip.daysInMonth - slip.paidDays,
      ];
    }),
    missing: covered.filter(({ account }) => !account?.uan).map(({ slip }) => label(slip)),
  };
};

const esi = (items) => {
  const covered = items.filter(({ slip }) => slip.esi > 0);
  return {
    columns: [...PERSON, "ESI number", "Days paid", "ESI wages", "Employee share", "Employer share"],
    rows: covered.map(({ slip, account }) => {
      const wages =
        slip.basic + slip.hra + slip.otherAllowances +
        (PAYROLL_RULES.esiOnOvertime ? slip.overtimePay || 0 : 0);
      return [
        ...person(slip), account?.esiNumber || "", slip.paidDays, wages, slip.esi,
        Math.ceil(wages * PAYROLL_RULES.esiEmployerRate),
      ];
    }),
    missing: covered.filter(({ account }) => !account?.esiNumber).map(({ slip }) => label(slip)),
  };
};

const register = (items) => {
  const amounts = [
    ["Basic", "basic"], ["HRA", "hra"], ["Other allowances", "otherAllowances"],
    ["Overtime hours", "overtimeHours"], ["Overtime pay", "overtimePay"], ["Bonus", "bonus"],
    ["Gross earnings", "grossEarnings"], ["PF", "pf"], ["ESI", "esi"],
    ["Professional tax", "professionalTax"],
    ["Fines", "fines"], ["Advances and recoveries", "recoveries"], ["Other deductions", "otherDeductions"],
    ["Total deductions", "totalDeductions"], ["Net pay", "netPay"],
  ];
  return {
    columns: [...PERSON, "Designation", "Days in month", "Paid days", ...amounts.map(([name]) => name), "Status"],
    rows: items.map(({ slip }) => [
      ...person(slip), slip.designation, slip.daysInMonth, slip.paidDays,
      ...amounts.map(([, key]) => slip[key] || 0), slip.status === "PAID" ? "Paid" : "Finalized",
    ]),
    missing: [],
  };
};

export const PAYROLL_EXPORTS = {
  // Only salaries still to be paid, so nobody is paid twice. Those in a final
  // settlement are paid there.
  bank: { build: bank, wanted: (slip) => slip.status === "FINALIZED" && !slip.exit && slip.netPay > 0 },
  pf: { build: pf, wanted: () => true },
  esi: { build: esi, wanted: () => true },
  register: { build: register, wanted: () => true },
};
