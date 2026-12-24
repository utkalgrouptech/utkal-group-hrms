import EmployeeCodeConfig from "../models/EmployeeCodeConfig.js";
import { COMPANIES } from "../config/companies.js";

// "UG-" + 7 with 4 digits -> "UG-0007"
export const formatEmployeeCode = ({ prefix, separator, nextNumber, paddingLength }) =>
  `${prefix || ""}${separator || ""}${String(nextNumber).padStart(paddingLength || 0, "0")}`;

// Create missing employee-code settings. Existing ones are never changed.
export const ensureEmployeeCodeConfigs = async () => {
  await EmployeeCodeConfig.bulkWrite(
    COMPANIES.map(({ code, prefix, nextNumber, paddingLength }) => ({
      updateOne: {
        filter: { company: code },
        update: {
          $setOnInsert: {
            company: code,
            prefix,
            nextNumber,
            paddingLength,
            separator: "",
            isActive: true,
          },
        },
        upsert: true,
      },
    }))
  );

  return EmployeeCodeConfig.find().sort({ company: 1 });
};
