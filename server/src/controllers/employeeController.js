import fs from "fs";
import path from "path";
import Employee from "../models/Employee.js";
import mongoose from "mongoose";
import { COMPANIES, COMPANY_CODES } from "../config/companies.js";
import {
  REQUIRED_EMPLOYEE_DOCUMENTS,
  normalizeDocumentName,
  getMissingRequiredDocuments,
} from "../config/requiredDocuments.js";
import { findApplicationProblem, findSubmissionProblem } from "../services/applicationCheck.js";
import { CHECKLIST } from "../services/joiningKitText.js";
import { HttpError, handle } from "../utils/http.js";
import { joiningKitFileName } from "../utils/joiningKitName.js";
import Exit from "../models/Exit.js";
import { addHistory } from "../services/employeeHistory.js";
import Payslip from "../models/Payslip.js";
import { leavingDate } from "../services/analytics.js";
import { isValidDate, joiningDate } from "../utils/dates.js";
import { assertObjectId, isHQ } from "../utils/scope.js";
import EmployeeCodeConfig from "../models/EmployeeCodeConfig.js";
import { formatEmployeeCode } from "../services/employeeCodeService.js";
import {
  createJoiningKitBuffer,
  generateJoiningKitPdf,
} from "../services/joiningKitService.js";

// Create a new employee joining record  




export const createEmployee = async (req, res) => {
  try {
    // Only Site HR can create employee joining forms
    if (req.admin?.role !== "HR") {
      return res.status(403).json({
        success: false,
        message: "Only Site HR can create employee joining forms",
      });
    }

    // Get company and site from the logged-in Site HR account
    const assignedCompany = String(
      req.admin.assignedCompany || ""
    ).trim().toUpperCase();

    const assignedSite = String(
      req.admin.assignedSite || ""
    ).trim();

    if (
      !COMPANY_CODES.includes(assignedCompany) ||
      !assignedSite
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Your account does not have a valid company and site assignment. Please contact HQ HR.",
      });
    }

    const allowedFields = [
      "personalDetails",
      "addresses",
      "educationDetails",
      "trainingMemberships",
      "languagesKnown",
      "previousEmployments",
      "familyDetails",
      "otherDetails",
      "employmentDetails",
      "policyAcceptance",
      "assetsIssued",
      "assetDeclaration",
      "employeeDeclaration",
    ];

    const safeEmployeeData = {};

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        safeEmployeeData[field] = req.body[field];
      }
    });

    // Allow incomplete Drafts without an employee name
    safeEmployeeData.personalDetails = {
      ...(safeEmployeeData.personalDetails || {}),
      name: String(
        safeEmployeeData.personalDetails?.name || ""
      ).trim(),
    };

    // Always use the logged-in Site HR's assigned company and site
    safeEmployeeData.employmentDetails = {
      ...(safeEmployeeData.employmentDetails || {}),
      company: assignedCompany,
      clientSite: assignedSite,
    };

    // Convert language Yes/No values into Boolean values
    if (Array.isArray(safeEmployeeData.languagesKnown)) {
      safeEmployeeData.languagesKnown =
        safeEmployeeData.languagesKnown.map((language) => ({
          ...language,
          speak: language.speak === true || language.speak === "Yes",
          read: language.read === true || language.read === "Yes",
          write: language.write === true || language.write === "Yes",
        }));
    }

    const employee = await Employee.create({
      ...safeEmployeeData,
      status: "DRAFT",
      createdBy: req.admin._id,
    });

    return res.status(201).json({
      success: true,
      message: "Employee joining form saved as Draft",
      employee,
    });

  } catch (error) {
    console.error("Employee Registration Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create employee Draft",
      error: error.message,
    });
  }
};


const JOINING_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_VERIFICATION",
  "CORRECTION_REQUIRED",
  "APPROVED",
  "REJECTED",
];

// Matches text that contains what the user typed, whatever characters it has.
const containsText = (text) =>
  new RegExp(text.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

export const getAllEmployees = async (req, res) => {
  try {
    // ?search=a&search=b arrives as a list, which no filter here accepts
    if (Object.values(req.query).some((value) => typeof value !== "string")) {
      return res.status(400).json({
        success: false,
        message: "Each filter can be given only once",
      });
    }

    const {
      search,
      designation,
      clientSite,
      isActive,
      status,
      company,
      employmentType,
      page = 1,
      limit = 10,
    } = req.query;

    const pageNumber = Math.max(1, parseInt(page, 10) || 1);
    const limitNumber = Math.min(
      100,
      Math.max(1, parseInt(limit, 10) || 10)
    );

    // Start with the site-access scope set by middleware
    const query = { ...(req.employeeScope || {}) };

    // Search by employee name or employee ID
    if (search?.trim()) {
      const searchRegex = containsText(search);

      query.$or = [
        { "personalDetails.name": searchRegex },
        { employeeId: searchRegex },
        { "employmentDetails.clientSite": searchRegex },
        {
          "employmentDetails.company": {
            $in: COMPANIES.filter(({ name }) => searchRegex.test(name)).map(
              ({ code }) => code
            ),
          },
        },
      ];
    }

    // Site HR keeps the company of their own site
    if (company && req.admin.role !== "HR") {
      query["employmentDetails.company"] = company;
    }

    if (employmentType) {
      query["employmentDetails.employmentType"] =
        employmentType === "NONE" ? { $in: ["", null] } : employmentType;
    }

    // Filter by designation
    if (designation?.trim()) {
      query["employmentDetails.designation"] = containsText(designation);
    }

    // Filter by client site
    // Site HR cannot override their assigned site
    if (clientSite) {
      if (
        req.admin.role === "HR" &&
        clientSite.trim() !== req.admin.assignedSite
      ) {
        return res.status(403).json({
          success: false,
          message: "You can access only your assigned site",
        });
      }

      if (req.admin.role !== "HR") {
        query["employmentDetails.clientSite"] = containsText(clientSite);
      }
    }

    // Filter active / inactive employees
    if (isActive !== undefined) {
      if (!["true", "false"].includes(isActive)) {
        return res.status(400).json({
          success: false,
          message: "isActive must be true or false",
        });
      }

      query.isActive = isActive === "true";
    }

    // Everything HQ still has to decide
    if (status === "WAITING") {
      query.status = { $in: ["SUBMITTED", "UNDER_VERIFICATION"] };
    } else if (status) {
      if (!JOINING_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid employee status",
        });
      }

      query.status = status;
    }

    const totalEmployees = await Employee.countDocuments(query);

    const employees = await Employee.find(query)
      .select("-__v")
      // The ID keeps the pages in step when dates are the same
      .sort(status === "WAITING" ? { submittedAt: 1, _id: 1 } : { createdAt: -1, _id: -1 })
      .skip((pageNumber - 1) * limitNumber)
      .limit(limitNumber);

    return res.status(200).json({
      success: true,
      totalEmployees,
      currentPage: pageNumber,
      totalPages: Math.ceil(totalEmployees / limitNumber),
      employees,
    });
  } catch (error) {
    console.error("Get Employees Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch employees",
    });
  }
};


// Numbers for the dashboard and the Document Verification page.
export const getVerificationStats = handle(async (req, res) => {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const { company } = req.query;
  const scope = company ? { "employmentDetails.company": String(company) } : {};

  const [statusCounts, recentlyVerified, inReview] = await Promise.all([
    Employee.aggregate([{ $match: scope }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Employee.countDocuments({ ...scope, verifiedAt: { $gte: weekAgo } }),
    Employee.find({ ...scope, status: { $in: ["UNDER_VERIFICATION", "CORRECTION_REQUIRED"] } })
      .select("uploadedDocuments")
      .lean(),
  ]);

  const documents = inReview.flatMap(summarizeRequiredDocuments);
  const byStatus = Object.fromEntries(JOINING_STATUSES.map((status) => [status, 0]));
  statusCounts.forEach(({ _id, count }) => {
    byStatus[_id] = count;
  });

  res.json({
    success: true,
    byStatus,
    recentlyVerified,
    documentsToReview: documents.filter(({ status }) => status === "PENDING").length,
    rejectedDocuments: documents.filter(({ status }) => status === "REJECTED").length,
  });
});

// Only a draft can be deleted: nobody has reviewed it and it has no employee ID.
export const deleteDraft = handle(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new HttpError(400, "Invalid employee ID");
  }

  const employee = await Employee.findOneAndDelete({
    ...req.employeeScope,
    _id: req.params.id,
    status: "DRAFT",
  });
  if (!employee) throw new HttpError(409, "Only drafts can be deleted");

  deleteUploadedFiles(employee.uploadedDocuments.map((document) => document.filePath));
  res.json({ success: true, message: "Draft deleted" });
});

export const getEmployeeById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    // Check access using the logged-in user's employee scope
    const employee = await Employee.findOne({
      _id: id,
      ...(req.employeeScope || {}),
    }).select("-__v");

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found or access denied",
      });
    }

    return res.status(200).json({
      success: true,
      employee,
    });
  } catch (error) {
    console.error("Get Employee Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch employee details",
    });
  }
};


export const updateEmployee = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate employee ID
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    // Validate request body
    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body) ||
      Object.keys(req.body).length === 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide employee details to update",
      });
    }

    const allowedFields = [
      "personalDetails",
      "addresses",
      "educationDetails",
      "trainingMemberships",
      "languagesKnown",
      "previousEmployments",
      "familyDetails",
      "otherDetails",
      "employmentDetails",
      
      "policyAcceptance",
      "assetsIssued",
      "assetDeclaration",
      "employeeDeclaration",
    ];

    // Convert nested objects into MongoDB dot notation
    const flattenObject = (obj, prefix = "", result = {}) => {
      Object.entries(obj).forEach(([key, value]) => {
        const path = prefix ? `${prefix}.${key}` : key;

        if (
          value &&
          typeof value === "object" &&
          !Array.isArray(value) &&
          !(value instanceof Date)
        ) {
          flattenObject(value, path, result);
        } else {
          result[path] = value;
        }
      });

      return result;
    };

    const updates = flattenObject(req.body);

    // Prevent changes to protected fields
    const invalidFields = Object.keys(updates).filter(
      (field) => !allowedFields.includes(field.split(".")[0])
    );

    if (invalidFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Some fields cannot be updated",
        fields: invalidFields,
      });
    }

    const existingEmployee = await Employee.findOne({
  _id: id,
  ...(req.employeeScope || {}),
});

if (!existingEmployee) {
  return res.status(404).json({
    success: false,
    message: "Employee not found",
  });
}

// Site HR cannot change company or site assignment. The form always sends
// these fields, so only a different value is refused.
if (req.admin.role === "HR") {
  const attemptedChanges = [
    "employmentDetails.company",
    "employmentDetails.clientSite",
  ].filter(
    (field) =>
      updates[field] !== undefined &&
      updates[field] !== existingEmployee.get(field)
  );

  if (attemptedChanges.length > 0) {
    return res.status(403).json({
      success: false,
      message: "Site HR cannot change employee company or site assignment",
      fields: attemptedChanges,
    });
  }
}

// Submitted and approved applications are locked for everyone
if (!["DRAFT", "CORRECTION_REQUIRED"].includes(existingEmployee.status)) {
  return res.status(403).json({
    success: false,
    message: "You can only edit Draft or Correction Required applications",
  });
}

// Apply updated fields
Object.entries(updates).forEach(([field, value]) => {
  existingEmployee.set(field, value);
});

const removedFiles = removeUnlinkedCertificates(existingEmployee);
const employee = await existingEmployee.save();
deleteUploadedFiles(removedFiles);

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Employee updated successfully",
      employee,
    });
  } catch (error) {
    console.error("Update Employee Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to update employee",
    });
  }
};



export const deactivateEmployee = async (req, res) => {
  try {
    const { id } = req.params;

    // Only HQ Admin and Super Admin can deactivate employees
    if (!["SUPER_ADMIN", "ADMIN"].includes(req.admin?.role)) {
      return res.status(403).json({
        success: false,
        message: "Only HQ Admin or Super Admin can deactivate employees",
      });
    }

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    const employee = await Employee.findOne({
      _id: id,
      ...(req.employeeScope || {}),
    });

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    if (!employee.isActive) {
      return res.status(400).json({
        success: false,
        message: "Employee is already inactive",
      });
    }

    employee.isActive = false;
    employee.deactivatedAt = new Date();
    employee.deactivatedBy = req.admin._id;

    await employee.save();

    return res.status(200).json({
      success: true,
      message: "Employee deactivated successfully",
      employee,
    });

  } catch (error) {
    console.error("Deactivate Employee Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to deactivate employee",
    });
  }
};




const showDay = (day) => day.split("-").reverse().join("-");

// Someone who left and comes back starts a new service with a new joining date.
// The earlier dates are kept, so past attendance and pay stay right.
const startNewService = async (employee, joined, left, admin) => {
  if (!isValidDate(joined)) throw new HttpError(400, "Please enter the new joining date");
  if (left && joined <= left) {
    throw new HttpError(400, `They worked here until ${showDay(left)}. The new joining date must be after that.`);
  }
  const before = joiningDate(employee);
  if (joined <= before) {
    throw new HttpError(400, `The new joining date must be after the earlier one (${showDay(before)})`);
  }
  const closedMonth = await Payslip.exists({
    employee: employee._id,
    month: joined.slice(0, 7),
    status: { $in: ["FINALIZED", "PAID"] },
  });
  if (closedMonth) {
    throw new HttpError(409, "The payslip of that month is already final. Choose a joining date in a later month.");
  }

  employee.earlierService.push({ joined: before, left });
  employee.personalDetails.dateOfJoining = new Date(`${joined}T00:00:00.000Z`);
  // Age, the date itself, and whether they are registered a second time
  const problem = await findApplicationProblem(employee);
  if (problem) throw new HttpError(400, problem);

  addHistory(employee, admin, {
    type: "REJOINED",
    date: joined,
    changes: [{ label: "Joining date", from: showDay(before), to: showDay(joined) }],
    note: left ? `Earlier service ended on ${showDay(left)}` : "",
  });
};

export const activateEmployee = handle(async (req, res) => {
  const { id } = req.params;
  if (!isHQ(req.admin)) throw new HttpError(403, "Only HQ Admin or Super Admin can activate employees");
  assertObjectId(id);

  const employee = await Employee.findOne({ _id: id, ...(req.employeeScope || {}) });
  if (!employee) throw new HttpError(404, "Employee not found");
  if (employee.isActive) throw new HttpError(400, "Employee is already active");

  const exits = await Exit.find({ employee: id, status: { $in: ["OPEN", "SETTLED", "PAID"] } })
    .select("status lastWorkingDay")
    .sort({ lastWorkingDay: -1 });
  if (exits.some((exit) => exit.status !== "PAID")) {
    throw new HttpError(409, "This employee's exit is recorded. Cancel it in Exits & Settlement first.");
  }

  // An exit already followed by a new service does not count again.
  const counted = employee.earlierService.at(-1)?.left || "";
  const lastExit = exits.find((exit) => exit.lastWorkingDay > counted);
  const joined = req.body?.joiningDate;
  if (joined || lastExit) {
    if (employee.status !== "APPROVED") throw new HttpError(409, "Only an approved employee can join again");
    await startNewService(employee, joined, lastExit?.lastWorkingDay || leavingDate(employee), req.admin);
  }

  employee.isActive = true;
  employee.deactivatedAt = null;
  employee.deactivatedBy = null;
  await employee.save();

  res.json({
    success: true,
    message: joined
      ? `${employee.personalDetails.name} is active again and joins on ${showDay(joined)}. Please check the site, salary and bank details.`
      : "Employee activated successfully",
    employee,
  });
});



export const submitEmployee = async (req, res) => {
  try {
    const { id } = req.params;

    // Only Site HR can submit employee joining forms
    if (req.admin?.role !== "HR") {
      return res.status(403).json({
        success: false,
        message: "Only Site HR can submit employee joining forms",
      });
    }

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    const employee = await Employee.findOne({
      _id: id,
      ...(req.employeeScope || {}),
    });

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    if (!employee.isActive) {
      return res.status(400).json({
        success: false,
        message: "Inactive employee cannot be submitted",
      });
    }

    if (employee.status !== "DRAFT") {
      return res.status(400).json({
        success: false,
        message: "Only draft employees can be submitted",
      });
    }

    if (!employee.otherDetails?.declarationAccepted) {
      return res.status(400).json({
        success: false,
        message: DECLARATION_REQUIRED,
      });
    }

    // Validate six mandatory employee documents
    const missingDocuments = getMissingRequiredDocuments(employee);

    if (missingDocuments.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Please upload all six mandatory employee documents",
        missingDocuments,
      });
    }

    const problem = await findSubmissionProblem(employee);
    if (problem) return res.status(400).json({ success: false, message: problem });

    employee.status = "SUBMITTED";

    await employee.save();

    return res.status(200).json({
      success: true,
      message: "Employee joining form submitted successfully",
      employee,
    });

  } catch (error) {
    console.error("Submit Employee Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to submit employee joining form",
    });
  }
};


export const verifyEmployee = async (req, res) => {
  try {
    const { id } = req.params;

    // Only HQ Admin and Super Admin can verify employees
    if (!["SUPER_ADMIN", "ADMIN"].includes(req.admin?.role)) {
      return res.status(403).json({
        success: false,
        message: "Only HQ Admin and Super Admin can verify employees",
      });
    }

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    const employee = await Employee.findOne({
      _id: id,
      ...(req.employeeScope || {}),
    });

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    if (!employee.isActive) {
      return res.status(400).json({
        success: false,
        message: "Inactive employee cannot be verified",
      });
    }

    if (employee.status !== "SUBMITTED") {
      return res.status(400).json({
        success: false,
        message: "Only submitted employees can be verified",
      });
    }

    // Check all six mandatory employee documents
    const missingDocuments = getMissingRequiredDocuments(employee);

    if (missingDocuments.length > 0) {
      return res.status(400).json({
        success: false,
        message: "All six mandatory employee documents must be uploaded before verification",
        missingDocuments,
      });
    }

    employee.status = "UNDER_VERIFICATION";
    employee.verifiedBy = req.admin._id;
    employee.verifiedAt = new Date();

    await employee.save();

    return res.status(200).json({
      success: true,
      message: "Employee verified successfully",
      employee,
    });

  } catch (error) {
    console.error("Verify Employee Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to verify employee",
    });
  }
};

export const requestEmployeeCorrection = async (req, res) => {
  try {
    const { id } = req.params;
// Only HQ Admin and Super Admin can request corrections
if (!["SUPER_ADMIN", "ADMIN"].includes(req.admin?.role)) {
  return res.status(403).json({
    success: false,
    message: "Only HQ Admin and Super Admin can request employee corrections",
  });
}

    const { remarks } = req.body;

    // Validate employee ID
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID.",
      });
    }

    // Validate correction remarks
    if (!remarks || typeof remarks !== "string" || !remarks.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please provide correction remarks.",
      });
    }

   const employee = await Employee.findOne({
  _id: id,
  ...(req.employeeScope || {}),
});

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found.",
      });
    }

    // Employee must be active
    if (!employee.isActive) {
      return res.status(400).json({
        success: false,
        message: "Cannot request correction for an inactive employee.",
      });
    }

    // Sending a rejected application for correction reopens it
    if (!["UNDER_VERIFICATION", "REJECTED"].includes(employee.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot request correction. Current status is ${employee.status}.`,
      });
    }

    // Update correction details
    employee.status = "CORRECTION_REQUIRED";
    employee.correctionRemarks = remarks.trim();
    employee.correctionRequestedBy = req.admin._id;
    employee.correctionRequestedAt = new Date();

    await employee.save();

    return res.status(200).json({
      success: true,
      message: "Employee correction requested successfully.",
      employee,
    });
  } catch (error) {
    console.error("Request employee correction error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while requesting employee correction.",
    });
  }
};


export const resubmitEmployee = async (req, res) => {
  try {
    const { id } = req.params;

    if (req.admin?.role !== "HR") {
      return res.status(403).json({
        success: false,
        message: "Only Site HR can resubmit corrected employees",
      });
    }

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    const employee = await Employee.findOne({
      _id: id,
      ...(req.employeeScope || {}),
    });

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    if (!employee.isActive) {
      return res.status(400).json({
        success: false,
        message: "Inactive employee cannot be resubmitted",
      });
    }

    if (employee.status !== "CORRECTION_REQUIRED") {
      return res.status(400).json({
        success: false,
        message: "Only employees requiring correction can be resubmitted",
      });
    }

    if (!employee.otherDetails?.declarationAccepted) {
      return res.status(400).json({
        success: false,
        message: DECLARATION_REQUIRED,
      });
    }

    // Validate six mandatory employee documents
    const missingDocuments = getMissingRequiredDocuments(employee);

    if (missingDocuments.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Please upload all six mandatory employee documents before resubmission",
        missingDocuments,
      });
    }

    const problem = await findSubmissionProblem(employee);
    if (problem) return res.status(400).json({ success: false, message: problem });

    employee.status = "SUBMITTED";
    employee.resubmittedBy = req.admin._id;
    employee.resubmittedAt = new Date();

    await employee.save();

    return res.status(200).json({
      success: true,
      message: "Employee corrections resubmitted successfully",
      employee,
    });

  } catch (error) {
    console.error("Resubmit employee error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to resubmit employee",
      error: error.message,
    });
  }
};


export const approveEmployee = async (req, res) => {
  try {
    const { id } = req.params;
    const { exceptionReason } = req.body;

    // Only SUPER_ADMIN and ADMIN can approve
    if (!["SUPER_ADMIN", "ADMIN"].includes(req.admin?.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to approve employees",
      });
    }

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    const employee = await Employee.findOne({
      _id: id,
      ...(req.employeeScope || {}),
    });

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    if (!employee.isActive) {
      return res.status(400).json({
        success: false,
        message: "Inactive employee cannot be approved",
      });
    }

    if (employee.status !== "UNDER_VERIFICATION") {
      return res.status(400).json({
        success: false,
        message: "Only verified employees can be approved",
      });
    }

    if (!employee.verifiedAt || !employee.verifiedBy) {
      return res.status(400).json({
        success: false,
        message: "Employee verification must be completed before approval",
      });
    }

    // All six mandatory documents must be VERIFIED
    const incompleteDocuments = getMissingRequiredDocuments(
      employee,
      ["VERIFIED"]
    );

    const hasIncompleteDocuments = incompleteDocuments.length > 0;
    const isSuperAdmin = req.admin.role === "SUPER_ADMIN";

    // ADMIN cannot approve with incomplete documents
    if (hasIncompleteDocuments && !isSuperAdmin) {
      return res.status(400).json({
        success: false,
        message: "All six mandatory documents must be verified before approval",
        incompleteDocuments,
      });
    }

    // SUPER_ADMIN must provide a reason for an exception
    if (hasIncompleteDocuments && isSuperAdmin) {
      if (
        typeof exceptionReason !== "string" ||
        !exceptionReason.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Super Admin must provide an exception reason",
          incompleteDocuments,
        });
      }
    }

    // Generate employee code only if one does not already exist
    if (!employee.employeeId) {
      const company = employee.employmentDetails?.company;

      if (!company) {
        return res.status(400).json({
          success: false,
          message: "Employee company is missing",
        });
      }

      // Skip numbers that an existing employee already has
      let code;
      do {
        const config = await EmployeeCodeConfig.findOneAndUpdate(
          { company, isActive: true },
          { $inc: { nextNumber: 1 } },
          { returnDocument: "before", runValidators: true }
        );

        if (!config) {
          return res.status(400).json({
            success: false,
            message: `No active employee code configuration found for ${company}`,
          });
        }

        code = formatEmployeeCode(config);
      } while (await Employee.exists({ employeeId: code }));

      employee.employeeId = code;
    }

    // Save exception details only when an exception is used
    employee.approvedWithDocumentException = hasIncompleteDocuments;
    employee.approvalExceptionReason = hasIncompleteDocuments
      ? exceptionReason.trim()
      : "";
    employee.approvalExceptionBy = hasIncompleteDocuments
      ? req.admin._id
      : null;
    employee.approvalExceptionAt = hasIncompleteDocuments
      ? new Date()
      : null;

    // Final approval
    employee.status = "APPROVED";
    employee.approvedBy = req.admin._id;
    employee.approvalDate = new Date();

    // Save employee approval
    await employee.save();

    // Generate joining kit after successful approval
    try {
      const joiningKit = await generateJoiningKitPdf(employee);

      employee.joiningKitPdfPath = joiningKit.filePath;
      employee.joiningKitGeneratedAt = joiningKit.generatedAt;
      employee.joiningKitGenerationError = "";

      await employee.save();

      console.log(
        `Joining Kit generated successfully for ${employee.employeeId}`
      );
    } catch (kitError) {
      console.error("Joining Kit PDF Error:", kitError.message);

      employee.joiningKitGenerationError = kitError.message;

      try {
        await employee.save();
      } catch (saveError) {
        console.error("Failed to save joining kit error:", saveError.message);
      }
    }

    return res.status(200).json({
      success: true,
      message: hasIncompleteDocuments
        ? "Employee approved with document exception"
        : "Employee approved and employee code generated successfully",
      employee,
      incompleteDocuments,
    });

  } catch (error) {
    console.error("Approve employee error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to approve employee",
      error: error.message,
    });
  }
};


export const rejectEmployee = async (req, res) => {
  try {
    const { id } = req.params;
    const { rejectionReason } = req.body;

    // Only Admin and Super Admin can reject employees
    if (!["SUPER_ADMIN", "ADMIN"].includes(req.admin.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to reject employees",
      });
    }

    // Validate MongoDB employee ID
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    // Validate rejection reason
    if (
      typeof rejectionReason !== "string" ||
      !rejectionReason.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason is required",
      });
    }

   const employee = await Employee.findOne({
  _id: id,
  ...(req.employeeScope || {}),
});

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    if (!employee.isActive) {
      return res.status(400).json({
        success: false,
        message: "Inactive employee cannot be rejected",
      });
    }

    if (!["SUBMITTED", "UNDER_VERIFICATION"].includes(employee.status)) {
  return res.status(400).json({
    success: false,
    message: "Only submitted or under-verification employees can be rejected",
  });
}

    employee.status = "REJECTED";
    employee.rejectedBy = req.admin._id;
    employee.rejectedAt = new Date();
    employee.rejectionReason = rejectionReason.trim();

    await employee.save();

    return res.status(200).json({
      success: true,
      message: "Employee rejected successfully",
      employee,
    });
  } catch (error) {
    console.error("Reject employee error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to reject employee",
      error: error.message,
    });
  }
};


const EDUCATION_CERTIFICATE = "Education Certificate";
const DECLARATION_REQUIRED =
  "Please confirm the employee's declaration in Other Details before submission";

// Drops certificates that were replaced, or whose education entry was removed.
// Reviewed ones stay as a record. Returns the files to delete after saving.
const removeUnlinkedCertificates = (employee) => {
  const linked = employee.educationDetails.map((item) => String(item.certificateDocumentId));
  const unlinked = employee.uploadedDocuments.filter(
    (document) =>
      document.documentName === EDUCATION_CERTIFICATE &&
      document.status === "UPLOADED" &&
      !linked.includes(String(document._id))
  );

  unlinked.forEach((document) => employee.uploadedDocuments.pull({ _id: document._id }));
  return unlinked.map((document) => document.filePath);
};

// Taken on the joining form with the camera and the signature pad.
const CAPTURED_DOCUMENTS = ["Photograph", "Employee Signature"];

// Error message if one of these names is already verified for the employee.
const verifiedDocumentError = (employee, documentNames) => {
  const verified = employee.uploadedDocuments.find(
    ({ documentName, status }) =>
      status === "VERIFIED" && documentNames.includes(documentName)
  );
  return verified && `${verified.documentName} is already verified and cannot be changed`;
};

// A new copy of a document replaces the last one, unless HQ has reviewed it.
// Returns the files to delete after saving.
const removeReplacedDocuments = (employee, documentNames) => {
  const replaced = [...new Set(documentNames)].flatMap((name) =>
    employee.uploadedDocuments
      .filter((document) => document.documentName === name && document.status === "UPLOADED")
      .slice(0, -1)
  );

  replaced.forEach((document) => employee.uploadedDocuments.pull({ _id: document._id }));
  return replaced.map((document) => document.filePath);
};

const deleteUploadedFiles = (filePaths) =>
  filePaths.forEach((filePath) =>
    fs.rmSync(path.resolve("uploads/employees", path.basename(filePath)), { force: true })
  );

export const uploadEmployeeDocument = async (req, res) => {
  try {
    const { id } = req.params;
    const { documentName, educationIndex } = req.body;

    const cleanupFile = () => {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
    };

    if (!mongoose.isValidObjectId(id)) {
      cleanupFile();
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    if (
      typeof documentName !== "string" ||
      !documentName.trim()
    ) {
      cleanupFile();
      return res.status(400).json({
        success: false,
        message: "Document name is required",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a document to upload",
      });
    }

    const employee = await Employee.findOne({
      _id: id,
      ...(req.employeeScope || {}),
    });

    if (!employee) {
      cleanupFile();
      return res.status(404).json({
        success: false,
        message: "Employee not found or access denied",
      });
    }

    if (!employee.isActive) {
      cleanupFile();
      return res.status(400).json({
        success: false,
        message: "Cannot upload documents for an inactive employee",
      });
    }

    if (!["DRAFT", "CORRECTION_REQUIRED"].includes(employee.status)) {
      cleanupFile();
      return res.status(400).json({
        success: false,
        message:
          "Documents can only be uploaded for Draft or Correction Required employees",
      });
    }

    const filePath = `uploads/employees/${req.file.filename}`;

    // Education certificate: also linked to the selected education entry
    if (documentName.trim() === EDUCATION_CERTIFICATE) {
      const index = Number(educationIndex);

      if (
        educationIndex === undefined ||
        educationIndex === "" ||
        !Number.isInteger(index) ||
        index < 0 ||
        index >= employee.educationDetails.length
      ) {
        cleanupFile();
        return res.status(400).json({
          success: false,
          message: "A valid education entry is required",
        });
      }

      const education = employee.educationDetails[index];
      const previous = employee.uploadedDocuments.id(education.certificateDocumentId);

      if (previous?.status === "VERIFIED") {
        cleanupFile();
        return res.status(400).json({
          success: false,
          message: "This education certificate is already verified",
        });
      }

      employee.uploadedDocuments.push({
        documentName: EDUCATION_CERTIFICATE,
        fileName: req.file.originalname,
        filePath,
        uploadedAt: new Date(),
        status: "UPLOADED",
        remarks: "",
      });
      const document = employee.uploadedDocuments[employee.uploadedDocuments.length - 1];
      education.certificateDocumentId = document._id;

      const replacedFiles = removeUnlinkedCertificates(employee);
      await employee.save();
      deleteUploadedFiles(replacedFiles);

      return res.status(201).json({
        success: true,
        message: "Education certificate uploaded successfully",
        educationIndex: index,
        document,
      });
    }

    const verifiedError = verifiedDocumentError(employee, [documentName.trim()]);
    if (verifiedError) {
      cleanupFile();
      return res.status(400).json({
        success: false,
        message: verifiedError,
      });
    }

    // Normal employee documents
    employee.uploadedDocuments.push({
      documentName: documentName.trim(),
      fileName: req.file.originalname,
      filePath,
      uploadedAt: new Date(),
      status: "UPLOADED",
      remarks: "",
    });

    const replacedFiles = removeReplacedDocuments(employee, [documentName.trim()]);
    await employee.save();
    deleteUploadedFiles(replacedFiles);

    return res.status(201).json({
      success: true,
      message: "Employee document uploaded successfully",
      document:
        employee.uploadedDocuments[
          employee.uploadedDocuments.length - 1
        ],
    });
  } catch (error) {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    console.error("Upload employee document error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to upload employee document",
    });
  }
};


export const getEmployeeDocuments = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    // Check employee access based on logged-in user's assigned site
    const employee = await Employee.findOne({
      _id: id,
      ...(req.employeeScope || {}),
    }).select(
      "personalDetails.name employeeId employmentDetails.company uploadedDocuments"
    );

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found or access denied",
      });
    }

    return res.status(200).json({
      success: true,
      employee: {
        id: employee._id,
        name: employee.personalDetails?.name,
        employeeId: employee.employeeId,
        company: employee.employmentDetails?.company,
      },
      count: employee.uploadedDocuments.length,
      documents: employee.uploadedDocuments,
    });
  } catch (error) {
    console.error("Get employee documents error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch employee documents",
    });
  }
};

export const downloadEmployeeDocument = async (req, res) => {
  try {
    const { id, documentId } = req.params;

    // Validate IDs
    if (
      !mongoose.isValidObjectId(id) ||
      !mongoose.isValidObjectId(documentId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee or document ID",
      });
    }

    // Check employee access based on assigned company and site
    const employee = await Employee.findOne({
      _id: id,
      ...(req.employeeScope || {}),
    }).select("uploadedDocuments");

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found or access denied",
      });
    }

    // Find requested document
    const document = employee.uploadedDocuments.id(documentId);

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Employee document not found",
      });
    }

    // Resolve file from protected storage directory
    const filename = path.basename(document.filePath);

    const filePath = path.resolve(
      process.cwd(),
      "uploads",
      "employees",
      filename
    );

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: "Document file not found on server",
      });
    }

    // Download file
    return res.download(filePath, document.fileName, (error) => {
      if (error) {
        console.error("Document download error:", error);

        if (!res.headersSent) {
          res.status(500).json({
            success: false,
            message: "Failed to download employee document",
          });
        }
      }
    });
  } catch (error) {
    console.error("Download employee document error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to download employee document",
    });
  }
};


export const previewEmployeeDocument = async (req, res) => {
  try {
    const { id, documentId } = req.params;

    if (
      !mongoose.isValidObjectId(id) ||
      !mongoose.isValidObjectId(documentId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee or document ID",
      });
    }

    const employee = await Employee.findOne({
      _id: id,
      ...(req.employeeScope || {}),
    }).select("uploadedDocuments");

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found or access denied",
      });
    }

    const document = employee.uploadedDocuments.id(documentId);

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Employee document not found",
      });
    }

    if (!CAPTURED_DOCUMENTS.includes(document.documentName)) {
      return res.status(403).json({
        success: false,
        message: "Only the photograph and employee signature can be previewed",
      });
    }

    const filename = path.basename(document.filePath);

    const filePath = path.resolve(
      process.cwd(),
      "uploads",
      "employees",
      filename
    );

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: "Document file not found",
      });
    }

    const extension = path.extname(filename).toLowerCase();

    const contentTypes = {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
    };

    if (!contentTypes[extension]) {
      return res.status(400).json({
        success: false,
        message: "The document must be a JPG or PNG image",
      });
    }

    res.setHeader("Content-Type", contentTypes[extension]);
    res.setHeader("Content-Disposition", "inline");

    return res.sendFile(filePath);
  } catch (error) {
    console.error("Document preview error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to preview the document",
    });
  }
};


// Joining kit checklist: filled in by HQ, from verification onwards.
// Body: { itemKey: true | false, ... }
export const updateJoiningChecklist = handle(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new HttpError(400, "Invalid employee ID");
  }

  const keys = CHECKLIST.map(([, key]) => key);
  const answers = Object.entries(req.body || {});

  if (
    answers.length === 0 ||
    !answers.every(([key, answer]) => keys.includes(key) && typeof answer === "boolean")
  ) {
    throw new HttpError(400, "Please answer Yes or No for a checklist item");
  }

  const employee = await Employee.findOneAndUpdate(
    {
      _id: req.params.id,
      isActive: true,
      status: { $in: ["UNDER_VERIFICATION", "APPROVED"] },
    },
    {
      $set: Object.fromEntries(
        answers.map(([key, answer]) => [`joiningChecklist.${key}`, answer])
      ),
    },
    { returnDocument: "after" }
  );

  if (!employee) {
    throw new HttpError(
      409,
      "The checklist can be filled in once verification has started"
    );
  }

  res.json({ success: true, joiningChecklist: employee.joiningChecklist });
});

export const updateEmployeeDocumentStatus = async (req, res) => {
  try {
    const { id, documentId } = req.params;
    const { status, remarks } = req.body;

    // Validate IDs
    if (
      !mongoose.isValidObjectId(id) ||
      !mongoose.isValidObjectId(documentId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee or document ID",
      });
    }

    // Allow only authorized admin roles
   if (!["SUPER_ADMIN", "ADMIN"].includes(req.admin?.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to update document status",
      });
    }

    // Validate status
    if (!["VERIFIED", "REJECTED"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be VERIFIED or REJECTED",
      });
    }

    // Rejection requires remarks
    if (status === "REJECTED" && (!remarks || !remarks.trim())) {
      return res.status(400).json({
        success: false,
        message: "Remarks are required when rejecting a document",
      });
    }

    const employee = await Employee.findOne({
  _id: id,
  ...(req.employeeScope || {}),
});

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    if (!employee.isActive) {
  return res.status(400).json({
    success: false,
    message: "Cannot review documents for an inactive employee",
  });
}

if (employee.status !== "UNDER_VERIFICATION") {
  return res.status(400).json({
    success: false,
    message: "Documents can only be reviewed when the employee is under verification",
  });
}

    const document = employee.uploadedDocuments.id(documentId);

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Employee document not found",
      });
    }

    // Only uploaded documents can be reviewed
    if (document.status !== "UPLOADED") {
      return res.status(400).json({
        success: false,
        message: `Cannot review a document with status ${document.status}`,
      });
    }

    document.status = status;
    document.remarks = status === "REJECTED" ? remarks.trim() : "";
    if (status === "REJECTED") {
      employee.documentRejections.push({
        documentId: document._id,
        documentName: document.documentName,
        remarks: document.remarks,
        by: req.admin._id,
      });
    }

    await employee.save();

    return res.status(200).json({
      success: true,
      message: `Employee document ${status.toLowerCase()} successfully`,
      document,
    });
  } catch (error) {
    console.error("Update employee document status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update employee document status",
    });
  }
};

export const deleteEmployeeDocument = async (req, res) => {
  try {
    const { id, documentId } = req.params;

    // Validate IDs
    if (
      !mongoose.isValidObjectId(id) ||
      !mongoose.isValidObjectId(documentId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee or document ID",
      });
    }

  const employee = await Employee.findOne({
  _id: id,
  ...(req.employeeScope || {}),
});

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

if (!employee.isActive) {
  return res.status(400).json({
    success: false,
    message: "Cannot delete documents for an inactive employee",
  });
}

if (!["DRAFT", "CORRECTION_REQUIRED", "UNDER_VERIFICATION"].includes(employee.status)) {
  return res.status(400).json({
    success: false,
    message: "Documents cannot be deleted at this employee status",
  });
}

    const document = employee.uploadedDocuments.id(documentId);

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Employee document not found",
      });
    }

    // Site HR can take back a wrong upload, until HQ has reviewed it
    if (
      req.admin.role === "HR" &&
      (document.status !== "UPLOADED" || employee.status === "UNDER_VERIFICATION")
    ) {
      return res.status(403).json({
        success: false,
        message: "A document that HQ has reviewed can be removed only by HQ",
      });
    }

    employee.educationDetails.forEach((education) => {
      if (String(education.certificateDocumentId) === documentId) {
        education.certificateDocumentId = null;
      }
    });
    employee.uploadedDocuments.pull({ _id: documentId });
    await employee.save();
    deleteUploadedFiles([document.filePath]);

    return res.status(200).json({
      success: true,
      message: "Employee document deleted successfully",
      documentId,
    });
  } catch (error) {
    console.error("Delete employee document error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete employee document",
    });
  }
};


// One line for each required document. A new copy waiting for review counts
// before the rejected one it replaces.
const summarizeRequiredDocuments = (employee) =>
  REQUIRED_EMPLOYEE_DOCUMENTS.map((required) => {
    const matchingDocuments = (employee.uploadedDocuments || []).filter((doc) =>
      required.aliases.includes(normalizeDocumentName(doc.documentName))
    );
    const has = (...statuses) =>
      matchingDocuments.some((doc) => statuses.includes(doc.status));

    let status = "MISSING";
    if (has("VERIFIED")) status = "VERIFIED";
    else if (has("UPLOADED", "PENDING")) status = "PENDING";
    else if (has("REJECTED")) status = "REJECTED";

    return {
      documentName: required.name,
      status,
      uploadedCount: matchingDocuments.length,
      uploadedDocuments: matchingDocuments,
    };
  });

export const getEmployeeDocumentSummary = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    const employee = await Employee.findOne({
      _id: id,
      ...(req.employeeScope || {}),
    }).select(
      "personalDetails.name employeeId employmentDetails.company uploadedDocuments"
    );

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found or access denied",
      });
    }

    const documents = summarizeRequiredDocuments(employee);

    const summary = {
      totalRequired: documents.length,
      uploaded: documents.filter(
        (doc) => doc.status !== "MISSING"
      ).length,
      verified: documents.filter(
        (doc) => doc.status === "VERIFIED"
      ).length,
      rejected: documents.filter(
        (doc) => doc.status === "REJECTED"
      ).length,
      pending: documents.filter(
        (doc) => doc.status === "PENDING"
      ).length,
      missing: documents.filter(
        (doc) => doc.status === "MISSING"
      ).length,
    };

    return res.status(200).json({
      success: true,
      employee: {
        id: employee._id,
        name: employee.personalDetails?.name,
        employeeId: employee.employeeId,
        company: employee.employmentDetails?.company,
      },
      summary,
      documents,
    });

  } catch (error) {
    console.error("Employee document summary error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to generate employee document summary",
    });
  }
};


export const getAttendanceRoster = async (req, res) => {
  try {
   const query = {
  ...(req.employeeScope || {}),
  isActive: true,
  status: "APPROVED",
  employeeId: { $exists: true, $nin: [null, ""] },
  "employmentDetails.company": {
    $exists: true,
    $nin: [null, ""],
  },
  "employmentDetails.clientSite": {
    $exists: true,
    $nin: [null, ""],
  },
};
    const { search, company, clientSite } = req.query;

    // Search by employee name or employee ID
    if (search?.trim()) {
      const searchRegex = containsText(search);

      query.$or = [
        { "personalDetails.name": searchRegex },
        { employeeId: searchRegex },
      ];
    }

    // Site HR cannot access another company or site
    if (req.admin.role === "HR") {
      query["employmentDetails.company"] = req.admin.assignedCompany;
      query["employmentDetails.clientSite"] = req.admin.assignedSite;
    } else {
      if (company) {
        query["employmentDetails.company"] = company;
      }

      if (clientSite) {
        query["employmentDetails.clientSite"] = containsText(clientSite);
      }
    }

    const employees = await Employee.find(query)
      .select(
        "employeeId personalDetails.name employmentDetails.company employmentDetails.clientSite employmentDetails.designation employmentDetails.employmentType"
      )
      .sort({ employeeId: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      totalEmployees: employees.length,
      employees,
    });
  } catch (error) {
    console.error("Attendance Roster Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch attendance roster",
    });
  }
};


export const submitJoiningApplication = async (req, res) => {
  const uploadedFilePaths = (req.files || []).map((file) => file.path);

  const cleanupFiles = () => {
    uploadedFilePaths.forEach((filePath) => {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    });
  };

  try {
    // Only Site HR can submit or resubmit joining applications
    if (req.admin?.role !== "HR") {
      cleanupFiles();

      return res.status(403).json({
        success: false,
        message:
          "Only Site HR can submit or resubmit employee joining applications",
      });
    }

    const employeeData = JSON.parse(req.body.employeeData || "{}");
    const documentNames = JSON.parse(req.body.documentNames || "[]");

    const allowedFields = [
      "personalDetails",
      "addresses",
      "educationDetails",
      "trainingMemberships",
      "languagesKnown",
      "previousEmployments",
      "familyDetails",
      "otherDetails",
      "employmentDetails",
      "policyAcceptance",
      "assetsIssued",
      "assetDeclaration",
      "employeeDeclaration",
    ];

    const name = employeeData.personalDetails?.name?.trim();
    const employment = employeeData.employmentDetails || {};

    // Convert language Yes/No values into Boolean values
    if (Array.isArray(employeeData.languagesKnown)) {
      employeeData.languagesKnown = employeeData.languagesKnown.map(
        (language) => ({
          ...language,
          speak: language.speak === true || language.speak === "Yes",
          read: language.read === true || language.read === "Yes",
          write: language.write === true || language.write === "Yes",
        })
      );
    }

    if (!name) {
      cleanupFiles();

      return res.status(400).json({
        success: false,
        message: "Employee full name is required",
      });
    }

    if (!COMPANY_CODES.includes(employment.company)) {
      cleanupFiles();

      return res.status(400).json({
        success: false,
        message: "Valid company is required",
      });
    }

    if (!employment.clientSite?.trim()) {
      cleanupFiles();

      return res.status(400).json({
        success: false,
        message: "Client site is required",
      });
    }

    // Site HR can submit employees only for assigned company and site
    if (employment.company !== req.admin.assignedCompany ||
        employment.clientSite.trim() !== req.admin.assignedSite?.trim()) {
      cleanupFiles();

      return res.status(403).json({
        success: false,
        message: "You can submit employees only for your assigned site",
      });
    }

    if (
      !Array.isArray(documentNames) ||
      documentNames.length !== uploadedFilePaths.length
    ) {
      cleanupFiles();

      return res.status(400).json({
        success: false,
        message: "Document names do not match uploaded files",
      });
    }

    const uploadedDocuments = (req.files || []).map((file, index) => ({
      documentName: String(documentNames[index] || "").trim(),
      fileName: file.originalname,
      filePath: `uploads/employees/${file.filename}`,
      uploadedAt: new Date(),
      status: "UPLOADED",
      remarks: "",
    }));

    if (uploadedDocuments.some((doc) => !doc.documentName)) {
      cleanupFiles();

      return res.status(400).json({
        success: false,
        message: "Every uploaded file must have a document name",
      });
    }

    const existingId = req.params.id;
    let employee;
    let removedFiles = [];

    if (existingId) {
      if (!mongoose.isValidObjectId(existingId)) {
        cleanupFiles();

        return res.status(400).json({
          success: false,
          message: "Invalid employee ID",
        });
      }

      employee = await Employee.findOne({
        _id: existingId,
        ...(req.employeeScope || {}),
      });

      if (!employee) {
        cleanupFiles();

        return res.status(404).json({
          success: false,
          message: "Employee not found or access denied",
        });
      }

      if (!["DRAFT", "CORRECTION_REQUIRED"].includes(employee.status)) {
        cleanupFiles();

        return res.status(400).json({
          success: false,
          message:
            "Only Draft or Correction Required applications can be submitted",
        });
      }

      const verifiedError = verifiedDocumentError(
        employee,
        uploadedDocuments.map((doc) => doc.documentName)
      );
      if (verifiedError) {
        cleanupFiles();

        return res.status(400).json({
          success: false,
          message: verifiedError,
        });
      }

      allowedFields.forEach((field) => {
        if (employeeData[field] !== undefined) {
          employee.set(field, employeeData[field]);
        }
      });

      removedFiles = removeUnlinkedCertificates(employee);
      employee.uploadedDocuments.push(...uploadedDocuments);
      removedFiles.push(
        ...removeReplacedDocuments(
          employee,
          uploadedDocuments.map((doc) => doc.documentName)
        )
      );

      if (employee.status === "CORRECTION_REQUIRED") {
        employee.resubmittedBy = req.admin._id;
        employee.resubmittedAt = new Date();
      }
    } else {
      const safeEmployeeData = {};

      allowedFields.forEach((field) => {
        if (employeeData[field] !== undefined) {
          safeEmployeeData[field] = employeeData[field];
        }
      });

      employee = new Employee({
        ...safeEmployeeData,
        uploadedDocuments,
        createdBy: req.admin._id,
      });
    }

    if (!employee.otherDetails?.declarationAccepted) {
      cleanupFiles();

      return res.status(400).json({
        success: false,
        message: DECLARATION_REQUIRED,
      });
    }

    // Validate all six mandatory employee documents
    const incompleteDocuments = getMissingRequiredDocuments(employee);

    if (incompleteDocuments.length > 0) {
      cleanupFiles();

      return res.status(400).json({
        success: false,
        message:
          "Please upload all six mandatory employee documents before submission",
        missingDocuments: incompleteDocuments,
      });
    }

    const problem = await findSubmissionProblem(employee);
    if (problem) {
      cleanupFiles();
      return res.status(400).json({ success: false, message: problem });
    }

    // Submit employee application
    employee.status = "SUBMITTED";

    await employee.save();
    deleteUploadedFiles(removedFiles);

    return res.status(200).json({
      success: true,
      message:
        "Employee joining application submitted successfully for verification",
      employee,
    });

  } catch (error) {
    cleanupFiles();

    console.error("Submit Joining Application Error:", error);

    return res.status(500).json({
      success: false,
      message:
        error.message || "Failed to submit employee joining application",
    });
  }
};


export const generateEmployeeJoiningKit = async (req, res) => {
  try {
    if (!["SUPER_ADMIN", "ADMIN"].includes(req.admin?.role)) {
      return res.status(403).json({
        success: false,
        message: "Only HQ Admin or Super Admin can generate the joining kit.",
      });
    }

    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found.",
      });
    }

    if (employee.status !== "APPROVED") {
      return res.status(400).json({
        success: false,
        message: "Joining kit can only be generated for approved employees.",
      });
    }

    if (!employee.employeeId) {
      return res.status(400).json({
        success: false,
        message: "Employee ID is missing.",
      });
    }

    const joiningKit = await generateJoiningKitPdf(employee);

    employee.joiningKitPdfPath = joiningKit.filePath;
    employee.joiningKitGeneratedAt = joiningKit.generatedAt;
    employee.joiningKitGenerationError = "";

    await employee.save();

    return res.status(200).json({
      success: true,
      message: "Joining Kit PDF generated successfully.",
      employeeId: employee.employeeId,
      joiningKitPdfPath: employee.joiningKitPdfPath,
      joiningKitGeneratedAt: employee.joiningKitGeneratedAt,
    });
  } catch (error) {
    console.error("Manual Joining Kit Generation Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
// Download the joining kit, built from the employee's current details.
export const downloadEmployeeJoiningKit = async (req, res) => {
  try {
    const employee = await Employee.findOne({
      _id: req.params.id,
      ...(req.employeeScope || {}),
    });

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found or access denied",
      });
    }

    if (employee.status !== "APPROVED" || !employee.employeeId) {
      return res.status(400).json({
        success: false,
        message: "The joining kit is available after the employee is approved.",
      });
    }

    const pdf = await createJoiningKitBuffer(employee);
    // Encoded, because the "·" and Indian-language names are not plain ASCII.
    const fileName = encodeURIComponent(joiningKitFileName(employee)).replace(
      /['()*]/g,
      (character) => `%${character.charCodeAt(0).toString(16)}`
    );
    res.set("Content-Disposition", `attachment; filename*=UTF-8''${fileName}`);

    return res.type("pdf").send(pdf);
  } catch (error) {
    console.error("Joining Kit Download Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create the joining kit",
    });
  }
};
