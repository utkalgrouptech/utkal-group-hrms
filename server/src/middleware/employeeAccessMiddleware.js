
import mongoose from "mongoose";
import Employee from "../models/Employee.js";

const employeeAccessMiddleware = async (req, res, next) => {
  try {
    const admin = req.admin;

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // SUPER_ADMIN and HQ ADMIN can access all sites
    if (["SUPER_ADMIN", "ADMIN"].includes(admin.role)) {
      req.employeeScope = {};
      return next();
    }

    // Site HR can access only the assigned company and site
    if (admin.role !== "HR") {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access employee records",
      });
    }

    if (!admin.assignedCompany || !admin.assignedSite?.trim()) {
      return res.status(403).json({
        success: false,
        message: "Your account does not have a valid site assignment",
      });
    }

    req.employeeScope = {
      "employmentDetails.company": admin.assignedCompany,
      "employmentDetails.clientSite": admin.assignedSite,
    };

    // Check site assignment when accessing a particular employee
    if (req.params.id) {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid employee ID",
        });
      }

      const employee = await Employee.findOne({
        _id: req.params.id,
        ...req.employeeScope,
      });

      if (!employee) {
        return res.status(404).json({
          success: false,
          message: "Employee not found or you do not have access to this site",
        });
      }
    }

 
// Check site assignment when creating an employee
if (
  req.method === "POST" &&
  !req.params.id &&
  !req.is("multipart/form-data")
) {
  let employmentDetails = req.body.employmentDetails;

  if (!employmentDetails && req.body.employeeData) {
    try {
      const parsedData = JSON.parse(req.body.employeeData);
      employmentDetails = parsedData.employmentDetails;
    } catch {
      return res.status(400).json({
        success: false,
        message: "Invalid employee details",
      });
    }
  }

  const { company, clientSite } = employmentDetails || {};

  // If company or site is provided, it must match the logged-in Site HR.
  // If omitted, createEmployee will assign them from the HR account.
  if (
    (company && company !== admin.assignedCompany) ||
    (clientSite &&
      clientSite.trim() !== admin.assignedSite.trim())
  ) {
    return res.status(403).json({
      success: false,
      message: "You can submit employees only for your assigned site",
    });
  }
}

    next();
  } catch (error) {
    console.error("Employee access check error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to verify employee access",
    });
  }
};

export default employeeAccessMiddleware;
