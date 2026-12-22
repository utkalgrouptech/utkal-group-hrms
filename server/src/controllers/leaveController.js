import Leave, { LEAVE_TYPES } from "../models/Leave.js";
import { HttpError, handle } from "../utils/http.js";
import { daysInclusive, isValidDate } from "../utils/dates.js";
import {
  assertObjectId,
  employeeSnapshot,
  findScopedEmployee,
  isHQ,
  siteFilter,
} from "../utils/scope.js";

export const getLeaves = handle(async (req, res) => {
  const filter = siteFilter(req.admin, req.query);
  if (req.query.status) filter.status = String(req.query.status);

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

  if (!["APPROVED", "REJECTED"].includes(status)) {
    throw new HttpError(400, "Status must be APPROVED or REJECTED");
  }
  if (status === "REJECTED" && !String(remarks).trim()) {
    throw new HttpError(400, "Please give a reason for rejecting");
  }

  // Matching on PENDING stops two admins reviewing the same request.
  const leave = await Leave.findOneAndUpdate(
    { _id: req.params.id, status: "PENDING" },
    {
      status,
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
