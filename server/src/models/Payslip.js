import mongoose from "mongoose";
import { employeeFields, adminRef } from "./employeeFields.js";

const n = { type: Number, default: 0 };

// One employee's pay for one month. Figures are copied here so later salary
// or attendance changes never alter a finalized payslip.
const payslipSchema = new mongoose.Schema(
  {
    ...employeeFields,
    designation: { type: String, default: "" },
    month: { type: String, required: true }, // YYYY-MM

    daysInMonth: n,
    presentDays: n,
    halfDays: n,
    weeklyOffs: n,
    paidLeaveDays: n,
    unpaidLeaveDays: n,
    absentDays: n,
    unmarkedDays: n,
    paidDays: n,

    monthlyGross: n,
    basic: n,
    hra: n,
    otherAllowances: n,
    bonus: n,
    overtimeHours: n,
    overtimePay: n,
    grossEarnings: n,

    // Basic pay that PF was worked out on. Missing on older payslips.
    pfWages: Number,
    pf: n,
    esi: n,
    professionalTax: n,
    fines: n,
    recoveries: n, // advances, damage, uniform and the like
    // What fines and recoveries are made of. See models/Deduction.js.
    deductionItems: {
      type: [
        {
          _id: false,
          deduction: { type: mongoose.Schema.Types.ObjectId, ref: "Deduction" },
          kind: String,
          label: String,
          amount: Number,
        },
      ],
      default: [],
    },
    otherDeductions: n,
    totalDeductions: n,
    netPay: n,

    remarks: { type: String, trim: true, default: "", maxlength: 500 },
    status: { type: String, enum: ["DRAFT", "FINALIZED", "PAID"], default: "DRAFT" },
    generatedBy: adminRef,
    finalizedBy: adminRef,
    finalizedAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    // How it was paid, entered by Accounts
    paymentMode: { type: String, default: "" },
    paymentReference: { type: String, trim: true, default: "", maxlength: 80 },
    paidBy: adminRef,
    // When it was last included in a downloaded bank sheet
    bankSheetAt: { type: Date, default: null },
    // When HR last opened the WhatsApp message for it
    messagedAt: { type: Date, default: null },
    // The private link in that message. Never sent with other payslip data.
    shareToken: { type: String, select: false },
    shareUntil: { type: Date, select: false },
    // Set when this salary is paid with a final settlement
    exit: { type: mongoose.Schema.Types.ObjectId, ref: "Exit", default: null },
  },
  { timestamps: true }
);

payslipSchema.index({ employee: 1, month: 1 }, { unique: true });
payslipSchema.index({ shareToken: 1 }, { unique: true, sparse: true });

export default mongoose.model("Payslip", payslipSchema);
