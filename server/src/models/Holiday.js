import mongoose from "mongoose";
import { COMPANY_CODES } from "../config/companies.js";
import { adminRef } from "./employeeFields.js";

// A paid day off. The Attendance page fills it in as a day off, and HR marks
// the people who worked.
const holidaySchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: [true, "Please enter the holiday name"], maxlength: 80 },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    // Empty = every company
    companies: [{ type: String, enum: COMPANY_CODES }],
    createdBy: adminRef,
  },
  { timestamps: true }
);

holidaySchema.index({ date: 1 });

export default mongoose.model("Holiday", holidaySchema);
