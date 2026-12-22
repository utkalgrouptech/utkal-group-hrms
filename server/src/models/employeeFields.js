import mongoose from "mongoose";
import { COMPANY_CODES } from "../config/companies.js";

// Employee details stored on leave, task and payroll records.
export const employeeFields = {
  employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
  employeeId: { type: String, required: true, trim: true },
  employeeName: { type: String, required: true, trim: true },
  company: { type: String, enum: COMPANY_CODES, required: true },
  clientSite: { type: String, required: true, trim: true },
};

export const adminRef = {
  type: mongoose.Schema.Types.ObjectId,
  ref: "Admin",
  default: null,
};
