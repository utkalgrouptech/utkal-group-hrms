
import mongoose from "mongoose";
import { COMPANY_CODES } from "../config/companies.js";

const adminSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      minlength: 8,
    },

    role: {
  type: String,
  required: true,
  enum: ["SUPER_ADMIN", "ADMIN", "HR", "ACCOUNTS"],
},

    // Site assignment for Site HR accounts
    assignedCompany: {
      type: String,
      enum: [...COMPANY_CODES, null],
      default: null,
    },

    assignedSite: {
      type: String,
      trim: true,
      default: "",
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    // Reminders shown in the bell. Anything not saved is on.
    notifications: {
      applications: { type: Boolean, default: true },
      leaveRequests: { type: Boolean, default: true },
      attendanceAlerts: { type: Boolean, default: true },
      payrollReminders: { type: Boolean, default: true },
      payRequests: { type: Boolean, default: true },
    },

    lastLoginAt: {
      type: Date,
      default: null,
    },

    // Raised to sign the account out everywhere. Logins carry this number.
    tokenVersion: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

const Admin = mongoose.model("Admin", adminSchema);

export default Admin;
