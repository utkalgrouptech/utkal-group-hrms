// The other half of a half day: PL is paid leave and uses half a day of the
// leave balance, LP is loss of pay. Payroll pays the other half from approved
// leave, so PL always has a half-day leave behind it.
import Attendance from "../models/Attendance.js";
import Leave from "../models/Leave.js";
import { HttpError } from "../utils/http.js";
import { isHQ } from "../utils/scope.js";
import { leaveDates } from "./leaveDays.js";
import { requestLeave } from "./leaveRequest.js";

export const HALF_DAY_TYPES = ["LP", "PL"];

const leaveOn = async (employee, date) =>
  (
    await Leave.find({
      employee,
      status: { $in: ["PENDING", "APPROVED"] },
      startDate: { $lte: date },
      endDate: { $gte: date },
    }).sort({ status: 1 })
  ).find((leave) => leaveDates(leave).includes(date));

const isPaid = (leave) => Boolean(leave) && leave.type !== "UNPAID";

/**
 * Checks the type chosen for a half day and asks for the leave PL needs. HQ's
 * own entry is approved at once; what Site HR enters waits for HQ as usual.
 * @returns the type to save. Without one, it follows the leave of that day.
 */
export const settleHalfDay = async ({ employee, date, type, admin }) => {
  const leave = await leaveOn(employee._id, date);
  if (!type) return isPaid(leave) ? "PL" : "LP";

  if (type === "LP") {
    if (isPaid(leave)) {
      throw new HttpError(409, "There is paid leave for this day. Choose PL, or cancel the leave first");
    }
    return type;
  }
  if (isPaid(leave)) return type;
  if (leave) throw new HttpError(409, "There is Leave Without Pay for this day. Choose LP, or cancel the leave first");

  await requestLeave(
    employee,
    { type: "EARNED", startDate: date, halfDay: true, reason: "Half day marked in attendance" },
    {
      requestedBy: admin._id,
      fromAttendance: true,
      ...(isHQ(admin) && { status: "APPROVED", reviewedBy: admin._id, reviewedAt: new Date() }),
    }
  );
  return type;
};

// The half day was corrected to something else: the leave made for it goes too.
export const releaseHalfDay = async ({ employee, date, admin }) => {
  const leave = await leaveOn(employee, date);
  if (!leave?.fromAttendance) return;
  if (leave.status === "APPROVED" && !isHQ(admin)) {
    throw new HttpError(409, "HQ approved the half-day paid leave of this day, so HQ must correct it");
  }
  leave.set({ status: "CANCELLED", cancelReason: "Attendance was corrected", cancelledBy: admin._id });
  await leave.save();
};

// Keeps the type in step after leave is approved, rejected or cancelled.
export const followLeave = async (leave, adminId) => {
  const type = leave.status === "APPROVED" && isPaid(leave) ? "PL" : "LP";
  const records = await Attendance.find({
    employee: leave.employee,
    attendanceDate: { $in: leaveDates(leave) },
    status: "HALF_DAY",
    halfDayType: { $ne: type },
  });
  for (const record of records) {
    if (adminId) {
      record.editHistory.push({
        previousStatus: "HALF_DAY",
        newStatus: "HALF_DAY",
        previousHalfDayType: record.halfDayType,
        newHalfDayType: type,
        editedBy: adminId,
        reason: `Leave ${leave.status.toLowerCase()}`,
      });
    }
    record.halfDayType = type;
    await record.save();
  }
};
