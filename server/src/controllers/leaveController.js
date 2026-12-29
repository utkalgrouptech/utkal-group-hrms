import fs from "fs/promises";
import path from "path";
import Attendance from "../models/Attendance.js";
import Leave from "../models/Leave.js";
import { HttpError, handle } from "../utils/http.js";
import {
  isValidDate,
  isValidMonth,
  joiningDate,
  todayIST,
} from "../utils/dates.js";
import Employee from "../models/Employee.js";
import { getPolicy } from "../models/Policy.js";
import { leaveBalance } from "../services/leaveBalance.js";
import { leaveDates } from "../services/leaveDays.js";
import { createLeavePdf } from "../services/leavePdf.js";
import { assertLeaveAvailable, requestLeave, sitesWithHR, waitsFor } from "../services/leaveRequest.js";
import { followLeave } from "../services/halfDay.js";
import { assertLeaveUnlocked } from "../services/payrollLock.js";
import {
  assertObjectId,
  employeeSnapshot,
  findScopedEmployee,
  isHQ,
  siteFilter,
  toEmployeeFilter,
} from "../utils/scope.js";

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

  const [leaves, sites] = await Promise.all([
    Leave.find(filter)
      .populate("requestedBy", "name role")
      .populate("reviewedBy", "name role")
      .sort({ createdAt: -1 })
      .lean(),
    sitesWithHR(),
  ]);

  res.json({
    success: true,
    count: leaves.length,
    leaves: leaves.map((leave) => (leave.status === "PENDING" ? { ...leave, waitsFor: waitsFor(leave, sites) } : leave)),
  });
});

export const createLeave = handle(async (req, res) => {
  const employee = await findScopedEmployee(req.admin, req.body.employee);
  const leave = await requestLeave(employee, req.body, { requestedBy: req.admin._id });
  res.status(201).json({ success: true, message: "Leave request submitted", leave });
});

// Leave is often approved after the day. Days marked absent meanwhile become
// leave, with the change kept in the attendance history.
const correctAbsence = async (leave, admin) => {
  if (leave.halfDay) return 0;
  const records = await Attendance.find({
    employee: leave.employee,
    attendanceDate: { $in: leaveDates(leave) },
    status: "ABSENT",
  });
  for (const record of records) {
    record.editHistory.push({
      previousStatus: record.status,
      newStatus: "LEAVE",
      previousCheckIn: record.checkIn,
      previousCheckOut: record.checkOut,
      editedBy: admin._id,
      reason: "Leave approved",
    });
    record.markedBy ??= admin._id;
    record.set({ source: "", status: "LEAVE", checkIn: "", checkOut: "", lastUpdatedBy: admin._id });
    await record.save();
  }
  return records.length;
};

// HQ decides any request. Site HR decides what employees of their own site
// asked for themselves, never what they entered on their own.
export const reviewLeave = handle(async (req, res) => {
  assertObjectId(req.params.id);
  const mayDecide = {
    ...siteFilter(req.admin),
    ...(!isHQ(req.admin) && { askedByEmployee: true }),
    _id: req.params.id,
  };
  if (!isHQ(req.admin) && !(await Leave.exists(mayDecide))) {
    throw new HttpError(403, "Only HQ can decide this request");
  }
  const { status, remarks = "" } = req.body;
  // A request that is over the allowance can be approved as Leave Without Pay.
  const asUnpaid = status === "APPROVED" && req.body.asUnpaid === true;

  if (!["APPROVED", "REJECTED"].includes(status)) {
    throw new HttpError(400, "Status must be APPROVED or REJECTED");
  }
  if (status === "REJECTED" && !String(remarks).trim()) {
    throw new HttpError(400, "Please give a reason for rejecting");
  }

  if (status === "APPROVED") {
    const pending = await Leave.findOne({ ...mayDecide, status: "PENDING" });
    if (pending) {
      await assertLeaveUnlocked(pending);
      const employee = await Employee.findById(pending.employee);
      if (!asUnpaid && employee) await assertLeaveAvailable(employee, pending, ["APPROVED"]);
    }
  }

  // Matching on PENDING stops two admins reviewing the same request.
  const leave = await Leave.findOneAndUpdate(
    { ...mayDecide, status: "PENDING" },
    {
      status,
      ...(asUnpaid && { type: "UNPAID" }),
      reviewRemarks: String(remarks),
      reviewedBy: req.admin._id,
      reviewedAt: new Date(),
    },
    { returnDocument: "after", runValidators: true }
  );
  if (!leave) throw new HttpError(409, "This request is no longer pending");

  await followLeave(leave, req.admin._id);
  const corrected = status === "APPROVED" ? await correctAbsence(leave, req.admin) : 0;
  res.json({
    success: true,
    message: `Leave ${status.toLowerCase()}${corrected ? `. ${corrected} day${corrected === 1 ? "" : "s"} marked absent now show${corrected === 1 ? "s" : ""} as leave.` : ""}`,
    leave,
  });
});

// Site HR can cancel pending requests; HQ can also cancel approved leave.
export const cancelLeave = handle(async (req, res) => {
  assertObjectId(req.params.id);
  const reason = String(req.body?.reason || "").trim();
  if (reason.length > 500) throw new HttpError(400, "The reason is too long");

  if (isHQ(req.admin)) {
    const approved = await Leave.findOne({ _id: req.params.id, status: "APPROVED" });
    if (approved) {
      if (!reason) throw new HttpError(400, "Please give a reason for cancelling approved leave");
      await assertLeaveUnlocked(approved);
    }
  }

  const leave = await Leave.findOneAndUpdate(
    {
      ...siteFilter(req.admin),
      _id: req.params.id,
      status: { $in: isHQ(req.admin) ? ["PENDING", "APPROVED"] : ["PENDING"] },
    },
    { status: "CANCELLED", cancelReason: reason, cancelledBy: req.admin._id },
    { returnDocument: "after" }
  );
  if (!leave) throw new HttpError(409, "This request cannot be cancelled");
  await followLeave(leave, req.admin._id);

  const marked = await Attendance.countDocuments({
    employee: leave.employee,
    attendanceDate: { $in: leaveDates(leave) },
    status: "LEAVE",
  });
  res.json({
    success: true,
    message: `Leave cancelled${marked ? `. Attendance still shows leave on ${marked} day${marked === 1 ? "" : "s"}; correct it there.` : ""}`,
    leave,
  });
});

// ---- Proof, such as a medical certificate, and the printed application ----

const findLeave = async (admin, id) => {
  assertObjectId(id);
  const leave = await Leave.findOne({ ...siteFilter(admin), _id: id })
    .populate("requestedBy", "name")
    .populate("reviewedBy", "name");
  if (!leave) throw new HttpError(404, "Leave not found");
  return leave;
};

export const uploadProof = handle(async (req, res) => {
  if (!req.file) throw new HttpError(400, "Please choose a JPG, PNG or PDF file");
  try {
    const leave = await findLeave(req.admin, req.params.id);
    if (!["PENDING", "APPROVED"].includes(leave.status)) {
      throw new HttpError(409, "A document can be added only to waiting or approved leave");
    }
    const before = leave.proof?.path;
    leave.proof = { path: req.file.path, name: req.file.originalname.slice(0, 200) };
    await leave.save();
    if (before) await fs.unlink(before).catch(() => {});
    res.json({ success: true, message: "Document added", leave });
  } catch (error) {
    await fs.unlink(req.file.path).catch(() => {});
    throw error;
  }
});

export const downloadProof = handle(async (req, res) => {
  const leave = await findLeave(req.admin, req.params.id);
  if (!leave.proof?.path) throw new HttpError(404, "No document was added");
  const file = path.resolve(leave.proof.path);
  if (!(await fs.stat(file).catch(() => null))) throw new HttpError(404, "The file is missing on the server");
  res.type(path.extname(file)).attachment(leave.proof.name).sendFile(file);
});

export const downloadLeave = handle(async (req, res) => {
  const leave = await findLeave(req.admin, req.params.id);
  const employee = await Employee.findById(leave.employee).select("employmentDetails.designation").lean();
  const pdf = await createLeavePdf({
    ...leave.toObject(),
    designation: employee?.employmentDetails?.designation || "",
  });
  const safeId = leave.employeeId.replace(/[^\w-]/g, "_");
  res.type("pdf").attachment(`Leave-${safeId}-${leave.startDate}.pdf`).send(pdf);
});
