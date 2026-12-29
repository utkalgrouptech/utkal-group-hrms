import mongoose from "mongoose";
import { employeeFields, adminRef } from "./employeeFields.js";

export const ATTACHMENT_KINDS = ["KPI", "NOTE", "IMAGE", "FLOW_CHART", "OTHER"];

// A file, or a text typed in the task such as a target or a note
const attachmentSchema = new mongoose.Schema({
  kind: { type: String, enum: ATTACHMENT_KINDS, required: true },
  text: { type: String, trim: true, default: "", maxlength: 2000 },
  name: { type: String, default: "" },
  path: { type: String, default: "" },
  addedBy: adminRef,
  addedByName: { type: String, default: "" },
  addedAt: { type: Date, default: Date.now },
});

// Who handed the task to whom, oldest first
const delegationSchema = new mongoose.Schema(
  {
    from: { type: mongoose.Schema.Types.ObjectId, ref: "Employee" },
    fromName: String,
    to: { type: mongoose.Schema.Types.ObjectId, ref: "Employee" },
    toName: String,
    note: { type: String, trim: true, default: "", maxlength: 500 },
    previousDueDate: String,
    dueDate: String,
    by: adminRef,
    byName: { type: String, default: "" },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const taskSchema = new mongoose.Schema(
  {
    ...employeeFields,
    title: { type: String, trim: true, required: [true, "Task title is required"], maxlength: 150 },
    description: { type: String, trim: true, default: "", maxlength: 2000 },
    priority: { type: String, enum: ["LOW", "MEDIUM", "HIGH"], default: "MEDIUM" },
    status: { type: String, enum: ["TO_DO", "IN_PROGRESS", "DONE"], default: "TO_DO" },
    startDate: { type: String, default: "" }, // empty on tasks made before it existed
    dueDate: { type: String, required: [true, "End date is required"] }, // the end date
    attachments: { type: [attachmentSchema], default: [] },
    delegations: { type: [delegationSchema], default: [] },
    assignedBy: adminRef,
    // When it was marked done. Empty again if the task is reopened.
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

taskSchema.pre("save", function setCompletedAt() {
  if (!this.isModified("status")) return;
  this.completedAt = this.status === "DONE" ? new Date() : null;
});

export default mongoose.model("Task", taskSchema);
