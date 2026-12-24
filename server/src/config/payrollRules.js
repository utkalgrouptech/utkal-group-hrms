// Statutory deduction rates. Confirm these with the group's accountant before
// running real payroll: they change by law and are switched on per employee.
export const PAYROLL_RULES = {
  pfRate: 0.12, // employee share of provident fund, on earned basic
  pfWageCeiling: 15000, // monthly basic above this is ignored for PF
  epsRate: 0.0833, // part of the employer's PF share that goes to the pension fund
  esiRate: 0.0075, // employee share of ESI, on earned gross
  esiEmployerRate: 0.0325, // employer share of ESI, on earned gross
  esiGrossLimit: 21000, // no ESI when the monthly gross salary is above this
};
