import mongoose from "mongoose";
import { employeeFields, adminRef } from "./employeeFields.js";

export const LEAVE_TYPES = ["EARNED", "SICK", "CASUAL", "UNPAID"];

const leaveSchema = new mongoose.Schema(
  {
    ...employeeFields,
    type: { type: String, enum: LEAVE_TYPES, required: true },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    days: { type: Number, required: true, min: 1 },
    reason: { type: String, trim: true, required: true, maxlength: 500 },
    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED", "CANCELLED"],
      default: "PENDING",
    },
    reviewRemarks: { type: String, trim: true, default: "", maxlength: 500 },
    requestedBy: adminRef,
    reviewedBy: adminRef,
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

leaveSchema.index({ employee: 1, startDate: 1 });

export default mongoose.model("Leave", leaveSchema);
