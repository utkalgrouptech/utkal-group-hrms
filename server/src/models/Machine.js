import mongoose from "mongoose";
import { COMPANY_CODES } from "../config/companies.js";
import { adminRef } from "./employeeFields.js";

// A face or fingerprint machine at a site. Faces and fingerprints stay on the
// machine; only the number and the time of each punch are sent here.
const machineSchema = new mongoose.Schema(
  {
    serial: { type: String, required: true, unique: true, trim: true, uppercase: true, match: /^[A-Z0-9_-]{4,40}$/ },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    company: { type: String, enum: COMPANY_CODES, required: true },
    clientSite: { type: String, required: true, trim: true, maxlength: 120 },
    isActive: { type: Boolean, default: true },
    // Numbers on the machine that differ from the number in the employee ID
    people: {
      type: [{ _id: false, pin: String, employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee" } }],
      default: [],
    },
    stamp: { type: String, default: "0" }, // where the machine continues sending
    lastSeenAt: { type: Date, default: null },
    lastPunch: { type: String, default: "" },
    createdBy: adminRef,
  },
  { timestamps: true }
);

export default mongoose.model("Machine", machineSchema);
