// Asking for leave, the same way for HR and for the employee's own login, and
// who decides it.
import Admin from "../models/Admin.js";
import Leave, { LEAVE_TYPES } from "../models/Leave.js";
import { getPolicy } from "../models/Policy.js";
import { isValidDate, joiningDate } from "../utils/dates.js";
import { HttpError } from "../utils/http.js";
import { employeeSnapshot, isHQ } from "../utils/scope.js";
import { findLeaveShortage } from "./leaveBalance.js";
import { datesToCharge } from "./leaveDays.js";

const monthName = (month) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

// Refuses paid leave beyond the monthly allowance. A new request also counts
// the requests still waiting; an approval counts only approved leave.
export const assertLeaveAvailable = async (employee, leave, statuses, instead = "Use Leave Without Pay for the rest.") => {
  const [policy, others] = await Promise.all([
    getPolicy(),
    Leave.find({
      employee: employee._id,
      status: { $in: statuses },
      ...(leave._id && { _id: { $ne: leave._id } }),
      startDate: { $lte: `${leave.endDate.slice(0, 4)}-12-31` },
      endDate: { $gte: `${leave.startDate.slice(0, 4)}-01-01` },
    }).lean(),
  ]);
  const shortage = findLeaveShortage({
    leave: {
      type: leave.type,
      startDate: leave.startDate,
      endDate: leave.endDate,
      dates: leave.dates,
      halfDay: leave.halfDay,
    },
    others,
    joined: joiningDate(employee),
    policy,
  });
  if (!shortage) return;

  const { available, month } = shortage;
  throw new HttpError(
    409,
    `${available === 0 ? "No paid leave is" : `Only ${available} day${available === 1 ? "" : "s"} of paid leave ${available === 1 ? "is" : "are"}`} available for ${monthName(month)}. ${instead}`
  );
};

/**
 * Checks and saves a request.
 * @param values  what was typed in the form
 * @param by      { requestedBy } for HR, { askedByEmployee: true } for the employee
 */
export const requestLeave = async (employee, values, by) => {
  const { type, startDate, reason, contactPhone = "", coveredBy = "" } = values;
  const halfDay = values.halfDay === true;
  const endDate = halfDay ? startDate : values.endDate;

  if (!LEAVE_TYPES.includes(type)) throw new HttpError(400, "Invalid leave type");
  if (!isValidDate(startDate) || !isValidDate(endDate)) {
    throw new HttpError(400, "Start and end dates are required");
  }
  if (endDate < startDate) {
    throw new HttpError(400, "End date cannot be before the start date");
  }
  if (startDate < joiningDate(employee)) {
    throw new HttpError(400, "Leave cannot start before the joining date");
  }
  if (typeof reason !== "string" || !reason.trim()) {
    throw new HttpError(400, "Please enter a reason");
  }
  if (typeof contactPhone !== "string" || typeof coveredBy !== "string") {
    throw new HttpError(400, "Please enter the details as text");
  }

  const overlap = await Leave.exists({
    employee: employee._id,
    status: { $in: ["PENDING", "APPROVED"] },
    startDate: { $lte: endDate },
    endDate: { $gte: startDate },
  });
  if (overlap) {
    throw new HttpError(
      409,
      by.askedByEmployee ? "You already have leave in that period" : "This employee already has leave in that period"
    );
  }
  const dates = await datesToCharge({ employee, startDate, endDate, policy: await getPolicy() });
  if (!dates.length) throw new HttpError(400, "These are all days off, so no leave is needed");
  await assertLeaveAvailable(employee, { type, startDate, endDate, dates, halfDay }, ["PENDING", "APPROVED"], by.fromAttendance ? "Choose LP." : undefined);

  return Leave.create({
    ...employeeSnapshot(employee),
    type,
    startDate,
    endDate,
    halfDay,
    dates,
    days: halfDay ? 0.5 : dates.length,
    reason,
    contactPhone,
    coveredBy,
    ...by,
  });
};

// ---- Who decides ----
// A request from an employee goes to the Site HR of their site. Requests that
// Site HR enters, and those of sites without a Site HR, go to HQ.

export const sitesWithHR = async () =>
  (
    await Admin.find({ role: "HR", isActive: true, assignedCompany: { $ne: null } })
      .select("assignedCompany assignedSite")
      .lean()
  ).map(({ assignedCompany, assignedSite }) => ({ company: assignedCompany, clientSite: assignedSite }));

export const waitsFor = (leave, sites) =>
  leave.askedByEmployee &&
  sites.some((site) => site.company === leave.company && site.clientSite === leave.clientSite)
    ? "SITE_HR"
    : "HQ";

// A filter for the waiting requests this login is expected to decide.
export const toDecide = async (admin) => {
  if (!isHQ(admin)) return { status: "PENDING", askedByEmployee: true };
  const sites = await sitesWithHR();
  return {
    status: "PENDING",
    ...(sites.length && { $or: [{ askedByEmployee: { $ne: true } }, { $nor: sites }] }),
  };
};
