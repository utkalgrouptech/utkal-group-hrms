
import mongoose from "mongoose";
import { COMPANY_CODES } from "../config/companies.js";

const attendanceEditHistorySchema = new mongoose.Schema(
  {
    previousStatus: {
      type: String,
      enum: ["PRESENT", "ABSENT", "HALF_DAY", "LEAVE", "WEEKLY_OFF"],
      required: true,
    },
    newStatus: {
      type: String,
      enum: ["PRESENT", "ABSENT", "HALF_DAY", "LEAVE", "WEEKLY_OFF"],
      required: true,
    },
    previousHalfDayType: { type: String, default: "" },
    newHalfDayType: { type: String, default: "" },
    previousCheckIn: {
      type: String,
      default: "",
    },
    newCheckIn: {
      type: String,
      default: "",
    },
    previousCheckOut: {
      type: String,
      default: "",
    },
    newCheckOut: {
      type: String,
      default: "",
    },
    editedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
    },
    editedAt: {
      type: Date,
      default: Date.now,
    },
    reason: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { _id: true }
);

const attendanceSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },

    employeeId: {
      type: String,
      required: true,
      trim: true,
    },

    employeeName: {
      type: String,
      required: true,
      trim: true,
    },

    company: {
      type: String,
      enum: COMPANY_CODES,
      required: true,
    },

    clientSite: {
      type: String,
      required: true,
      trim: true,
    },

    // Store as YYYY-MM-DD to avoid timezone date shifts.
    attendanceDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },

    status: {
      type: String,
      enum: ["PRESENT", "ABSENT", "HALF_DAY", "LEAVE", "WEEKLY_OFF"],
      required: true,
    },

    // Only for a half day: LP is loss of pay, PL is paid leave for the other
    // half. Empty on half days from before the type existed.
    halfDayType: { type: String, enum: ["", "LP", "PL"], default: "" },

    // Manually entered by Site HR in 24-hour HH:mm format.
    checkIn: {
      type: String,
      default: "",
      match: /^$|^([01]\d|2[0-3]):([0-5]\d)$/,
    },

    checkOut: {
      type: String,
      default: "",
      match: /^$|^([01]\d|2[0-3]):([0-5]\d)$/,
    },

    remarks: {
      type: String,
      trim: true,
      default: "",
    },

    markedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
      required: [
        function () {
          return this.source !== "MACHINE";
        },
        "Who marked this is missing",
      ],
    },

    // MACHINE while the times come from a face or fingerprint machine. A
    // correction by hand clears it, and later punches no longer change it.
    source: { type: String, enum: ["", "MACHINE"], default: "" },

    lastUpdatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },

    editHistory: {
      type: [attendanceEditHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// One attendance record per employee per date.
attendanceSchema.index(
  { employee: 1, attendanceDate: 1 },
  { unique: true }
);

const Attendance = mongoose.model("Attendance", attendanceSchema);

export default Attendance;
