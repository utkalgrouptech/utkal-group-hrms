// What an Accounts login may use. Everything else is refused, so a new part of
// the HRMS stays closed to Accounts until it is added here.
const ID = "[a-f0-9]{24}";
const ALLOWED = [
  ["GET", "/api/auth/profile"],
  ["POST", "/api/auth/change-password"],
  ["GET", "/api/notifications"],
  ["PUT", "/api/notifications/preferences"],
  ["GET", "/api/payroll"],
  ["GET", "/api/payroll/to-pay"],
  ["GET", "/api/payroll/accounts"],
  ["GET", "/api/payroll/export"],
  ["POST", "/api/payroll/status"], // only to mark salaries as paid
  ["GET", `/api/payroll/${ID}/pdf`],
  ["GET", "/api/overtime"],
  ["GET", "/api/overtime/pdf"],
  ["GET", "/api/deductions"],
  ["GET", `/api/exits/${ID}/pdf`],
  ["POST", `/api/exits/${ID}/status`], // only to mark a settlement as paid
].map(([method, path]) => [method, new RegExp(`^${path}/?$`)]);

export const accountsMayUse = ({ method, originalUrl }) => {
  const path = originalUrl.split("?")[0];
  return ALLOWED.some(([allowed, pattern]) => allowed === method && pattern.test(path));
};
