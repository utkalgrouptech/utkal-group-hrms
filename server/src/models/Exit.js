import mongoose from "mongoose";
import { employeeFields, adminRef } from "./employeeFields.js";

export const EXIT_TYPES = [
  "RESIGNED",
  "TERMINATED",
  "ABSCONDED",
  "CONTRACT_ENDED",
  "RETIRED",
  "DECEASED",
];
export const CLEARANCE = ["assetsReturned", "idCardReturned", "siteHandover", "duesChecked"];
export const PAYMENTS = ["leaveEncashment", "gratuity", "bonus", "otherPayment"];
export const RECOVERIES = ["noticeRecovery", "advanceRecovery", "assetRecovery", "otherRecovery"];

const amounts = (keys) =>
  Object.fromEntries(
    keys.map((key) => [
      key,
      { type: Number, default: 0, min: [0, "Amounts cannot be negative"] },
    ])
  );

// An employee leaving, from the notice to the final settlement:
// OPEN -> SETTLED (amounts locked) -> PAID. An OPEN one can be CANCELLED.
const exitSchema = new mongoose.Schema(
  {
    ...employeeFields,
    designation: { type: String, default: "" },
    joinedOn: { type: String, default: "" },
    type: { type: String, enum: EXIT_TYPES, required: true },
    lastWorkingDay: { type: String, required: true },
    reason: { type: String, trim: true, default: "", maxlength: 500 },
    status: {
      type: String,
      enum: ["OPEN", "SETTLED", "PAID", "CANCELLED"],
      default: "OPEN",
    },
    // Whether the person was active before, to restore on cancelling
    wasActive: { type: Boolean, default: true },

    clearance: Object.fromEntries(CLEARANCE.map((key) => [key, { type: Boolean, default: false }])),
    ...amounts(PAYMENTS),
    ...amounts(RECOVERIES),
    remarks: { type: String, trim: true, default: "", maxlength: 500 },

    // Fixed when the settlement is locked
    salaries: [{ _id: false, month: String, netPay: Number }],
    salaryDue: { type: Number, default: 0 },
    netAmount: { type: Number, default: 0 },

    recordedBy: adminRef,
    settledBy: adminRef,
    settledAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    paidBy: adminRef,
    paymentMode: { type: String, default: "" },
    paymentReference: { type: String, trim: true, default: "", maxlength: 80 },
  },
  { timestamps: true }
);

// Only one exit can be in progress for a person.
exitSchema.index(
  { employee: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ["OPEN", "SETTLED"] } } }
);

export default mongoose.model("Exit", exitSchema);
