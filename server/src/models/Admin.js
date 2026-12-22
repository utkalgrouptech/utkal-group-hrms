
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
  enum: ["SUPER_ADMIN", "ADMIN", "HR"],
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
  },
  {
    timestamps: true,
  }
);

const Admin = mongoose.model("Admin", adminSchema);

export default Admin;
