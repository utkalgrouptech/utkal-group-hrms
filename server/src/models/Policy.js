import mongoose from "mongoose";
import { adminRef } from "./employeeFields.js";

// Rules HQ can change in Settings. There is one record for the whole group.
const policySchema = new mongoose.Schema(
  {
    key: { type: String, default: "company", unique: true },
    leavePerMonth: {
      type: Number,
      default: 1,
      min: [0, "Leave a month cannot be negative"],
      max: [10, "Leave a month cannot be more than 10 days"],
    },
    // Unused leave moves to the next month, until December.
    carryForward: { type: Boolean, default: true },
    // 0 = Sunday ... 6 = Saturday. null = it differs from person to person.
    weeklyOffDay: { type: Number, default: null, min: 0, max: 6 },
    // When off, weekly offs and holidays inside a leave are not taken from the balance.
    leaveCountsOffDays: { type: Boolean, default: true },

    // Overtime: hours beyond the planned duty, or beyond a normal day without one
    normalHours: { type: Number, default: 8, min: 4, max: 12 },
    breakMinutes: { type: Number, default: 60, min: 0, max: 180 },
    overtimeFrom: { type: Number, default: 30, min: 15, max: 240 }, // minutes; less is ignored
    overtimeRate: { type: Number, default: 2, min: 1, max: 3 }, // times the normal hourly pay
    overtimeBase: { type: String, enum: ["GROSS", "BASIC"], default: "GROSS" },
    overtimeDays: { type: Number, default: 26, min: 0, max: 31 }, // 0 = days in the month

    // Draft payslips for last month are made by themselves on the 1st
    autoPayslips: { type: Boolean, default: true },
    updatedBy: adminRef,
  },
  { timestamps: true }
);

const Policy = mongoose.model("Policy", policySchema);

export const getPolicy = async () =>
  (await Policy.findOne({ key: "company" })) || new Policy();

export default Policy;
