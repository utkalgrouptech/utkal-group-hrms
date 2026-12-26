import mongoose from "mongoose";
import { employeeFields, adminRef } from "./employeeFields.js";

export const DEDUCTION_KINDS = {
  FINE: "Fine",
  DAMAGE: "Damage or loss",
  ADVANCE: "Advance or loan",
  UNIFORM: "Uniform or PPE",
  OTHER: "Other deduction",
};

// Money to take from an employee's salary, at once or over some months. What
// was really taken is kept on each payslip.
const deductionSchema = new mongoose.Schema(
  {
    ...employeeFields,
    kind: { type: String, enum: Object.keys(DEDUCTION_KINDS), required: true },
    reason: { type: String, trim: true, required: [true, "Please enter a reason"], maxlength: 300 },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    amount: { type: Number, required: true, min: 1 },
    months: { type: Number, default: 1, min: 1, max: 36 },
    startMonth: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    // The law asks for this before a fine
    heard: { type: Boolean, default: false },
    status: {
      type: String,
      // CLOSED = the rest was settled when the person left
      enum: ["PENDING", "APPROVED", "REJECTED", "CANCELLED", "CLOSED"],
      default: "PENDING",
    },
    requestedBy: adminRef,
    reviewedBy: adminRef,
    reviewedAt: { type: Date, default: null },
    reviewRemarks: { type: String, trim: true, default: "", maxlength: 300 },
    // The settlement that closed it, to open it again with the settlement
    exit: { type: mongoose.Schema.Types.ObjectId, ref: "Exit", default: null },
    messagedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

deductionSchema.index({ employee: 1, status: 1 });

export default mongoose.model("Deduction", deductionSchema);
