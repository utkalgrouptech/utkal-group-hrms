import mongoose from "mongoose";
import { adminRef } from "./employeeFields.js";

const text = { type: String, trim: true, default: "" };
const pattern = (match, message) => ({
  ...text,
  validate: { validator: (value) => !value || match.test(value), message },
});

// Bank, PF and ESI numbers of one employee. Kept apart from the employee
// record so only HQ ever receives them.
const payAccountSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      unique: true,
    },
    accountHolder: { ...text, maxlength: 120 },
    accountNumber: pattern(/^\d{9,18}$/, "The account number must have 9 to 18 digits."),
    ifsc: pattern(/^[A-Z]{4}0[A-Z0-9]{6}$/, "The IFSC must look like SBIN0001234."),
    bankName: { ...text, maxlength: 120 },
    uan: pattern(/^\d{12}$/, "The UAN must have 12 digits."),
    esiNumber: pattern(/^\d{10}$/, "The ESI number must have 10 digits."),
    updatedBy: adminRef,
  },
  { timestamps: true }
);

export default mongoose.model("PayAccount", payAccountSchema);
