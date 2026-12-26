import mongoose from "mongoose";
import { adminRef } from "./employeeFields.js";

// The employee's own login. Kept apart from admin accounts, so it can never
// open a part of the HRMS made for HR, HQ or Accounts.
const employeeLoginSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true, unique: true },
    password: { type: String, required: true, select: false },
    // Given by HR; the employee must choose their own at the first sign-in
    temporary: { type: Boolean, default: true },
    temporaryUntil: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date, default: null },
    givenBy: adminRef,
    givenAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("EmployeeLogin", employeeLoginSchema);
