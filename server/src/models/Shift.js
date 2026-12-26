import mongoose from "mongoose";
import { adminRef } from "./employeeFields.js";

const time = { type: String, required: true, match: /^([01]\d|2[0-3]):([0-5]\d)$/ };

// A duty timing HR can choose from, such as "Night 22:00 to 06:00". One that is
// no longer used is switched off, because old duties still point to it.
const shiftSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: [true, "Please enter a name for the shift"], maxlength: 40 },
    startTime: time,
    endTime: time, // earlier than the start = it ends the next day
    breakMinutes: { type: Number, default: 0, min: 0, max: 240 },
    isActive: { type: Boolean, default: true },
    updatedBy: adminRef,
  },
  { timestamps: true }
);

const Shift = mongoose.model("Shift", shiftSchema);

const USUAL = [
  { name: "General", startTime: "09:00", endTime: "18:00", breakMinutes: 60 },
  { name: "Morning", startTime: "06:00", endTime: "14:00" },
  { name: "Evening", startTime: "14:00", endTime: "22:00" },
  { name: "Night", startTime: "22:00", endTime: "06:00" },
];

export const ensureShifts = async () => {
  if (!(await Shift.exists({}))) await Shift.insertMany(USUAL);
};

export default Shift;
