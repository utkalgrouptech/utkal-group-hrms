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
    updatedBy: adminRef,
  },
  { timestamps: true }
);

const Policy = mongoose.model("Policy", policySchema);

export const getPolicy = async () =>
  (await Policy.findOne({ key: "company" })) || new Policy();

export default Policy;
