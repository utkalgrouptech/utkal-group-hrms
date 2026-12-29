import mongoose from "mongoose";
import { employeeFields, adminRef } from "./employeeFields.js";

export const LEAVE_TYPES = ["EARNED", "SICK", "CASUAL", "UNPAID"];

const leaveSchema = new mongoose.Schema(
  {
    ...employeeFields,
    type: { type: String, enum: LEAVE_TYPES, required: true },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    days: { type: Number, required: true, min: 0.5 },
    halfDay: { type: Boolean, default: false },
    // The days this leave uses. Empty on old leave, which uses every day.
    dates: { type: [String], default: [] },
    reason: { type: String, trim: true, required: true, maxlength: 500 },
    contactPhone: { type: String, trim: true, default: "", maxlength: 20 },
    coveredBy: { type: String, trim: true, default: "", maxlength: 120 },
    // Such as a medical certificate
    proof: { path: { type: String, default: "" }, name: { type: String, default: "" } },
    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED", "CANCELLED"],
      default: "PENDING",
    },
    reviewRemarks: { type: String, trim: true, default: "", maxlength: 500 },
    requestedBy: adminRef,
    // Sent from the employee's own login; their Site HR decides it
    askedByEmployee: { type: Boolean, default: false },
    // Made because a half day was marked as paid leave in attendance
    fromAttendance: { type: Boolean, default: false },
    reviewedBy: adminRef,
    reviewedAt: { type: Date, default: null },
    cancelReason: { type: String, trim: true, default: "", maxlength: 500 },
    cancelledBy: adminRef,
    messagedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

leaveSchema.index({ employee: 1, startDate: 1 });

export default mongoose.model("Leave", leaveSchema);
