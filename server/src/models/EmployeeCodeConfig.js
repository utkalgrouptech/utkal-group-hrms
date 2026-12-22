
import mongoose from "mongoose";
import { COMPANY_CODES } from "../config/companies.js";

const { Schema } = mongoose;

const employeeCodeConfigSchema = new Schema(
  {
    company: {
      type: String,
      enum: COMPANY_CODES,
      required: true,
      unique: true,
    },

    prefix: {
      type: String,
      default: "",
    },

    nextNumber: {
      type: Number,
      required: true,
      min: 1,
    },

    paddingLength: {
      type: Number,
      default: 0,
      min: 0,
    },

    separator: {
      type: String,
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

const EmployeeCodeConfig = mongoose.model(
  "EmployeeCodeConfig",
  employeeCodeConfigSchema
);

export default EmployeeCodeConfig;
