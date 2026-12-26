import mongoose from "mongoose";

// One face, finger, card or password check on a machine, in the machine's time.
const punchSchema = new mongoose.Schema(
  {
    machine: { type: mongoose.Schema.Types.ObjectId, ref: "Machine", required: true },
    pin: { type: String, required: true },
    at: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/ },
    way: { type: String, enum: ["FACE", "FINGER", "CARD", "PASSWORD", "OTHER"], default: "OTHER" },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", default: null }, // null = number not known
  },
  { timestamps: true }
);

// Machines often send the same punches again.
punchSchema.index({ machine: 1, pin: 1, at: 1 }, { unique: true });
punchSchema.index({ employee: 1, at: 1 });

export default mongoose.model("Punch", punchSchema);
