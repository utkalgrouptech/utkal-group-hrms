import mongoose from "mongoose";
import { employeeFields, adminRef } from "./employeeFields.js";

// Extra hours of one person on one day. Only approved hours are paid.
const overtimeSchema = new mongoose.Schema(
  {
    ...employeeFields,
    designation: { type: String, default: "" },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    hours: { type: Number, required: true, min: 0.5, max: 16 },
    dayOff: { type: Boolean, default: false }, // worked on a day off or holiday
    reason: { type: String, trim: true, default: "", maxlength: 300 },
    status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "PENDING" },

    // As they stood in attendance when this was entered
    checkIn: { type: String, default: "" },
    checkOut: { type: String, default: "" },
    dutyName: { type: String, default: "" },
    normalHours: { type: Number, default: 0 },

    requestedBy: adminRef,
    reviewedBy: adminRef,
    reviewedAt: { type: Date, default: null },
    reviewRemarks: { type: String, trim: true, default: "", maxlength: 300 },
  },
  { timestamps: true }
);

overtimeSchema.index({ employee: 1, date: 1 }, { unique: true });
overtimeSchema.index({ date: 1 });

export default mongoose.model("Overtime", overtimeSchema);
