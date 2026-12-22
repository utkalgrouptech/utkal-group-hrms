
import EmployeeCodeConfig from "../models/EmployeeCodeConfig.js";

const allowedCompanies = ["UTKAL", "UCL", "TOPFRONT"];

const isAuthorized = (req, res) => {
  if (!["SUPER_ADMIN", "ADMIN"].includes(req.admin?.role)) {
    res.status(403).json({
      success: false,
      message: "Only Admin or Super Admin can manage employee code configurations",
    });
    return false;
  }

  return true;
};

export const getEmployeeCodeConfigs = async (req, res) => {
  try {
    if (!isAuthorized(req, res)) return;

    const configurations = await EmployeeCodeConfig.find().sort({
      company: 1,
    });

    return res.status(200).json({
      success: true,
      count: configurations.length,
      configurations,
    });
  } catch (error) {
    console.error("Get employee code configurations error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch employee code configurations",
    });
  }
};

// PUT: Update a company's employee code format and sequence
export const updateEmployeeCodeConfig = async (req, res) => {
  try {
    if (!isAuthorized(req, res)) return;

    const company = req.params.company?.toUpperCase();

    if (!allowedCompanies.includes(company)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company",
      });
    }

    const { prefix, nextNumber, paddingLength, separator } = req.body;

    const updates = {};

    if (prefix !== undefined) {
      if (typeof prefix !== "string") {
        return res.status(400).json({
          success: false,
          message: "Prefix must be text",
        });
      }
      updates.prefix = prefix;
    }

    if (nextNumber !== undefined) {
      if (!Number.isInteger(nextNumber) || nextNumber < 1) {
        return res.status(400).json({
          success: false,
          message: "Next number must be a positive integer",
        });
      }
      updates.nextNumber = nextNumber;
    }

    if (paddingLength !== undefined) {
      if (
        !Number.isInteger(paddingLength) ||
        paddingLength < 0 ||
        paddingLength > 12
      ) {
        return res.status(400).json({
          success: false,
          message: "Padding length must be between 0 and 12",
        });
      }
      updates.paddingLength = paddingLength;
    }

    if (separator !== undefined) {
      if (typeof separator !== "string") {
        return res.status(400).json({
          success: false,
          message: "Separator must be text",
        });
      }
      updates.separator = separator;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide at least one configuration field to update",
      });
    }

    const configuration = await EmployeeCodeConfig.findOneAndUpdate(
      { company },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!configuration) {
      return res.status(404).json({
        success: false,
        message: "Employee code configuration not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Employee code configuration updated successfully",
      configuration,
    });
  } catch (error) {
    console.error("Update employee code configuration error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update employee code configuration",
    });
  }
};

// PATCH: Activate or deactivate a company's code generation
export const updateEmployeeCodeConfigStatus = async (req, res) => {
  try {
    if (!isAuthorized(req, res)) return;

    const company = req.params.company?.toUpperCase();
    const { isActive } = req.body;

    if (!allowedCompanies.includes(company)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company",
      });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be true or false",
      });
    }

    const configuration = await EmployeeCodeConfig.findOneAndUpdate(
      { company },
      { $set: { isActive } },
      { new: true, runValidators: true }
    );

    if (!configuration) {
      return res.status(404).json({
        success: false,
        message: "Employee code configuration not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Employee code generation ${isActive ? "activated" : "deactivated"} successfully`,
      configuration,
    });
  } catch (error) {
    console.error("Update employee code configuration status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update employee code configuration status",
    });
  }
};

// POST: Initialize default employee code configurations
export const initializeEmployeeCodeConfigs = async (req, res) => {
  try {
    if (!isAuthorized(req, res)) return;

    const defaultConfigs = [
      {
        company: "UTKAL",
        prefix: "UG-",
        nextNumber: 2675,
        paddingLength: 0,
        separator: "",
      },
      {
        company: "UCL",
        prefix: "",
        nextNumber: 110168408,
        paddingLength: 0,
        separator: "",
      },
      {
        company: "TOPFRONT",
        prefix: "TPF",
        nextNumber: 440,
        paddingLength: 6,
        separator: "",
      },
    ];

    const results = [];

    for (const config of defaultConfigs) {
      const savedConfig = await EmployeeCodeConfig.findOneAndUpdate(
        { company: config.company },
        { $setOnInsert: config },
        { new: true, upsert: true, runValidators: true }
      );

      results.push(savedConfig);
    }

    return res.status(200).json({
      success: true,
      message: "Employee code configurations initialized successfully",
      configurations: results,
    });
  } catch (error) {
    console.error("Employee code configuration error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to initialize employee code configurations",
    });
  }
};
