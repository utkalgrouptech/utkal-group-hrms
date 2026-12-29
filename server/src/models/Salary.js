import mongoose from "mongoose";
import { adminRef } from "./employeeFields.js";

const amount = { type: Number, default: 0, min: [0, "Amounts cannot be negative"] };

// Monthly salary structure of one employee.
const salarySchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      unique: true,
    },
    basic: { ...amount, required: true },
    hra: amount,
    otherAllowances: amount,
    professionalTax: amount, // 0 = not deducted
    pfEnabled: { type: Boolean, default: false },
    esiEnabled: { type: Boolean, default: false },
    updatedBy: adminRef,
  },
  { timestamps: true }
);

export default mongoose.model("Salary", salarySchema);
