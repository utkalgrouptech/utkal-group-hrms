import EmployeeCodeConfig from "../models/EmployeeCodeConfig.js";
import { COMPANIES } from "../config/companies.js";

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
