import mongoose from "mongoose";
import { WORK_MODES } from "../config/workOptions.js";
import { employeeFields, adminRef } from "./employeeFields.js";

// What one person does on one day. The shift's times are copied, so changing a
// shift later does not rewrite past days.
const dutySchema = new mongoose.Schema(
  {
    ...employeeFields,
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    off: { type: Boolean, default: false }, // a planned day off
    shift: { type: mongoose.Schema.Types.ObjectId, ref: "Shift", default: null },
    shiftName: { type: String, default: "" },
    startTime: { type: String, default: "" },
    endTime: { type: String, default: "" },
    breakMinutes: { type: Number, default: 0 },
    workMode: { type: String, enum: Object.keys(WORK_MODES), default: "ONSITE" },
    // Where or as what, such as "Main gate"
    post: { type: String, trim: true, default: "", maxlength: 80 },
    note: { type: String, trim: true, default: "", maxlength: 200 },
    assignedBy: adminRef,
  },
  { timestamps: true }
);

dutySchema.index({ employee: 1, date: 1 }, { unique: true });
dutySchema.index({ date: 1, company: 1, clientSite: 1 });

export default mongoose.model("Duty", dutySchema);
