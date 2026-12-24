import Leave, { LEAVE_TYPES } from "../models/Leave.js";
import { HttpError, handle } from "../utils/http.js";
import {
  daysInclusive,
  isValidDate,
  isValidMonth,
  joiningDate,
  todayIST,
} from "../utils/dates.js";
import Employee from "../models/Employee.js";
import { getPolicy } from "../models/Policy.js";
import { findLeaveShortage, leaveBalance } from "../services/leaveBalance.js";
import { assertLeaveUnlocked } from "../services/payrollLock.js";
import {
  assertObjectId,
  employeeSnapshot,
  findScopedEmployee,
  isHQ,
  siteFilter,
  toEmployeeFilter,
} from "../utils/scope.js";

const monthName = (month) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

// Refuses paid leave beyond the monthly allowance. A new request also counts
// the requests still waiting; an approval counts only approved leave.
const assertLeaveAvailable = async (employee, leave, statuses) => {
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
    leave: { type: leave.type, startDate: leave.startDate, endDate: leave.endDate },
    others,
    joined: joiningDate(employee),
    policy,
  });
  if (!shortage) return;

  const { available, month } = shortage;
  throw new HttpError(
    409,
    `${available === 0 ? "No paid leave is" : `Only ${available} day${available === 1 ? "" : "s"} of paid leave ${available === 1 ? "is" : "are"}`} available for ${monthName(month)}. Use unpaid leave for the rest.`
  );
};

// Paid leave earned, taken and left for each employee, as of one month.
export const getLeaveBalances = handle(async (req, res) => {
  const month = req.query.month || todayIST().slice(0, 7);
  if (!isValidMonth(month)) throw new HttpError(400, "Month must be in YYYY-MM format");

  const employees = await Employee.find({
    isActive: true,
    status: "APPROVED",
    ...toEmployeeFilter(siteFilter(req.admin, req.query)),
  })
    .select("employeeId personalDetails.name personalDetails.dateOfJoining employmentDetails")
    .sort({ "personalDetails.name": 1 });

  const [policy, leaves] = await Promise.all([
    getPolicy(),
    Leave.find({
      employee: { $in: employees.map((employee) => employee._id) },
      status: { $in: ["PENDING", "APPROVED"] },
      startDate: { $lte: `${month.slice(0, 4)}-12-31` },
      endDate: { $gte: `${month.slice(0, 4)}-01-01` },
    }).lean(),
  ]);

  res.json({
    success: true,
    month,
    leavePerMonth: policy.leavePerMonth,
    carryForward: policy.carryForward,
    balances: employees.map((employee) => ({
      ...employeeSnapshot(employee),
      ...leaveBalance({
        joined: joiningDate(employee),
        leaves: leaves.filter((leave) => leave.employee.equals(employee._id)),
        month,
        policy,
      }),
    })),
  });
});

export const getLeaves = handle(async (req, res) => {
  const filter = siteFilter(req.admin, req.query);
  if (req.query.status) filter.status = String(req.query.status);
  // Leave that covers one day, for the attendance page
  if (isValidDate(req.query.date)) {
    filter.startDate = { $lte: req.query.date };
    filter.endDate = { $gte: req.query.date };
  }

  const leaves = await Leave.find(filter)
    .populate("requestedBy", "name role")
    .populate("reviewedBy", "name role")
    .sort({ createdAt: -1 });

  res.json({ success: true, count: leaves.length, leaves });
});

export const createLeave = handle(async (req, res) => {
  const { employee: id, type, startDate, endDate, reason } = req.body;
  const employee = await findScopedEmployee(req.admin, id);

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

  const overlap = await Leave.exists({
    employee: employee._id,
    status: { $in: ["PENDING", "APPROVED"] },
    startDate: { $lte: endDate },
    endDate: { $gte: startDate },
  });
  if (overlap) {
    throw new HttpError(409, "This employee already has leave in that period");
  }
  await assertLeaveAvailable(employee, { type, startDate, endDate }, ["PENDING", "APPROVED"]);

  const leave = await Leave.create({
    ...employeeSnapshot(employee),
    type,
    startDate,
    endDate,
    days: daysInclusive(startDate, endDate),
    reason,
    requestedBy: req.admin._id,
  });

  res.status(201).json({ success: true, message: "Leave request submitted", leave });
});

export const reviewLeave = handle(async (req, res) => {
  assertObjectId(req.params.id);
  const { status, remarks = "" } = req.body;
  // HQ can approve a request that is over the allowance as unpaid leave.
  const asUnpaid = status === "APPROVED" && req.body.asUnpaid === true;

  if (!["APPROVED", "REJECTED"].includes(status)) {
    throw new HttpError(400, "Status must be APPROVED or REJECTED");
  }
  if (status === "REJECTED" && !String(remarks).trim()) {
    throw new HttpError(400, "Please give a reason for rejecting");
  }

  if (status === "APPROVED") {
    const pending = await Leave.findOne({ _id: req.params.id, status: "PENDING" });
    if (pending) {
      await assertLeaveUnlocked(pending);
      const employee = await Employee.findById(pending.employee);
      if (!asUnpaid && employee) await assertLeaveAvailable(employee, pending, ["APPROVED"]);
    }
  }

  // Matching on PENDING stops two admins reviewing the same request.
  const leave = await Leave.findOneAndUpdate(
    { _id: req.params.id, status: "PENDING" },
    {
      status,
      ...(asUnpaid && { type: "UNPAID" }),
      reviewRemarks: String(remarks),
      reviewedBy: req.admin._id,
      reviewedAt: new Date(),
    },
    { new: true, runValidators: true }
  );
  if (!leave) throw new HttpError(409, "This request is no longer pending");

  res.json({ success: true, message: `Leave ${status.toLowerCase()}`, leave });
});

// Site HR can cancel pending requests; HQ can also cancel approved leave.
export const cancelLeave = handle(async (req, res) => {
  assertObjectId(req.params.id);

  if (isHQ(req.admin)) {
    const approved = await Leave.findOne({ _id: req.params.id, status: "APPROVED" });
    if (approved) await assertLeaveUnlocked(approved);
  }

  const leave = await Leave.findOneAndUpdate(
    {
      ...siteFilter(req.admin),
      _id: req.params.id,
      status: { $in: isHQ(req.admin) ? ["PENDING", "APPROVED"] : ["PENDING"] },
    },
    { status: "CANCELLED" },
    { new: true }
  );
  if (!leave) throw new HttpError(409, "This request cannot be cancelled");

  res.json({ success: true, message: "Leave cancelled", leave });
});
