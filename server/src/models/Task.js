import mongoose from "mongoose";
import { employeeFields, adminRef } from "./employeeFields.js";

const taskSchema = new mongoose.Schema(
  {
    ...employeeFields,
    title: { type: String, trim: true, required: [true, "Task title is required"], maxlength: 150 },
    description: { type: String, trim: true, default: "", maxlength: 2000 },
    priority: { type: String, enum: ["LOW", "MEDIUM", "HIGH"], default: "MEDIUM" },
    status: { type: String, enum: ["TO_DO", "IN_PROGRESS", "DONE"], default: "TO_DO" },
    dueDate: { type: String, required: [true, "Due date is required"] },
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
