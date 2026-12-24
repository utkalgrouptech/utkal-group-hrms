import Payslip from "../models/Payslip.js";
import { HttpError } from "../utils/http.js";

// Attendance and leave feed the payslip, so they stay fixed once it is
// finalized. HQ can reopen a finalized payslip in Payroll; a paid one is final.
export const PAYSLIP_LOCKED =
  "The payslip for this month is already finalized. HQ must reopen it in Payroll first.";

// IDs (as text) of the employees whose payslip for the month is finalized or paid.
export const findPayslipLocks = async (employeeIds, month) => {
  const slips = await Payslip.find({
    employee: { $in: employeeIds },
    month,
    status: { $in: ["FINALIZED", "PAID"] },
  }).select("employee");

  return new Set(slips.map((slip) => String(slip.employee)));
};

// Refuses a change to leave that a finalized payslip has already counted.
export const assertLeaveUnlocked = async (leave) => {
  const locked = await Payslip.exists({
    employee: leave.employee,
    month: { $gte: leave.startDate.slice(0, 7), $lte: leave.endDate.slice(0, 7) },
    status: { $in: ["FINALIZED", "PAID"] },
  });
  if (locked) throw new HttpError(409, PAYSLIP_LOCKED);
};
