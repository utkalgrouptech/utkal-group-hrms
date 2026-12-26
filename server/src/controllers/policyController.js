import { COMPANY_CODES } from "../config/companies.js";
import { PAYROLL_RULES } from "../config/payrollRules.js";
import Holiday from "../models/Holiday.js";
import { getPolicy } from "../models/Policy.js";
import { HttpError, handle } from "../utils/http.js";
import { isValidDate, todayIST } from "../utils/dates.js";
import { assertObjectId, isHQ } from "../utils/scope.js";

const isWhole = (min, max) => (value) => Number.isInteger(value) && value >= min && value <= max;
// Settings that keep their value when they are not sent: [check, message]
const OPTIONAL = {
  leaveCountsOffDays: [(value) => typeof value === "boolean", "Choose whether days off count as leave"],
  normalHours: [(value) => typeof value === "number" && value >= 4 && value <= 12 && Number.isInteger(value * 2), "Normal hours must be 4 to 12"],
  breakMinutes: [isWhole(0, 180), "The break must be 0 to 180 minutes"],
  overtimeFrom: [isWhole(15, 240), "Overtime must start after 15 to 240 minutes"],
  overtimeRate: [(value) => typeof value === "number" && value >= 1 && value <= 3, "The overtime rate must be 1 to 3 times"],
  overtimeBase: [(value) => ["GROSS", "BASIC"].includes(value), "Choose the pay that overtime is worked out on"],
  overtimeDays: [(value) => value === 0 || isWhole(20, 31)(value), "Working days in a month must be 20 to 31"],
  autoPayslips: [(value) => typeof value === "boolean", "Choose whether draft payslips are made by themselves"],
};
const KEYS = ["leavePerMonth", "carryForward", "weeklyOffDay", ...Object.keys(OPTIONAL)];
const view = (policy) => Object.fromEntries(KEYS.map((key) => [key, policy[key]]));

export const readPolicy = handle(async (req, res) => {
  res.json({ success: true, policy: view(await getPolicy()), payrollRules: PAYROLL_RULES });
});

// Holidays from the start of this year. Site HR sees the ones for their company.
export const getHolidays = handle(async (req, res) => {
  const filter = { date: isValidDate(req.query.date) ? req.query.date : { $gte: `${todayIST().slice(0, 4)}-01-01` } };
  if (!isHQ(req.admin)) {
    filter.$or = [{ companies: { $size: 0 } }, { companies: req.admin.assignedCompany }];
  }
  const holidays = await Holiday.find(filter).sort({ date: 1, name: 1 }).lean();
  res.json({ success: true, holidays });
});

export const addHoliday = handle(async (req, res) => {
  const { name, date, companies = [] } = req.body;
  if (typeof name !== "string" || !name.trim()) throw new HttpError(400, "Please enter the holiday name");
  if (!isValidDate(date)) throw new HttpError(400, "Please choose the date");
  if (!Array.isArray(companies) || !companies.every((code) => COMPANY_CODES.includes(code))) {
    throw new HttpError(400, "Please choose companies from the list");
  }

  const sameDay = await Holiday.find({ date }).lean();
  const overlaps = sameDay.some(
    (other) =>
      !other.companies.length || !companies.length || other.companies.some((code) => companies.includes(code))
  );
  if (overlaps) throw new HttpError(409, "There is already a holiday on that day");

  const holiday = await Holiday.create({
    name,
    date,
    companies: [...new Set(companies)],
    createdBy: req.admin._id,
  });
  res.status(201).json({ success: true, message: "Holiday added", holiday });
});

export const removeHoliday = handle(async (req, res) => {
  assertObjectId(req.params.id);
  const holiday = await Holiday.findByIdAndDelete(req.params.id);
  if (!holiday) throw new HttpError(404, "Holiday not found");
  res.json({ success: true, message: "Holiday removed" });
});

export const savePolicy = handle(async (req, res) => {
  const { leavePerMonth, carryForward, weeklyOffDay } = req.body;

  // Half days are allowed, so the total is always clear.
  if (typeof leavePerMonth !== "number" || !Number.isInteger(leavePerMonth * 2)) {
    throw new HttpError(400, "Leave a month must be a number such as 1 or 1.5");
  }
  if (typeof carryForward !== "boolean") {
    throw new HttpError(400, "Choose whether unused leave carries forward");
  }
  if (weeklyOffDay !== null && ![0, 1, 2, 3, 4, 5, 6].includes(weeklyOffDay)) {
    throw new HttpError(400, "Choose a valid weekly off day");
  }

  const more = {};
  for (const [key, [fits, message]] of Object.entries(OPTIONAL)) {
    if (req.body[key] === undefined) continue;
    if (!fits(req.body[key])) throw new HttpError(400, message);
    more[key] = req.body[key];
  }

  const policy = await getPolicy();
  policy.set({ ...more, leavePerMonth, carryForward, weeklyOffDay, updatedBy: req.admin._id });
  await policy.save();

  res.json({ success: true, message: "Company policy saved", policy: view(policy) });
});
