// Dates are stored as YYYY-MM-DD strings to avoid timezone shifts.
export const isValidDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

export const isValidMonth = (value) =>
  typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

export const todayIST = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

// The employee's joining date as YYYY-MM-DD, or "" when it was never entered.
export const joiningDate = (employee) => {
  const value =
    employee.personalDetails?.dateOfJoining || employee.employmentDetails?.joinedAt;
  const date = new Date(value || NaN);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
};

export const addDays = (date, days) =>
  new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);

export const daysInclusive = (start, end) =>
  Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;

export const daysInMonth = (month) => {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number, 0)).getUTCDate();
};
