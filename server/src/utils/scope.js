import mongoose from "mongoose";
import Employee from "../models/Employee.js";
import { HttpError } from "./http.js";

export const isHQ = (admin) => ["SUPER_ADMIN", "ADMIN"].includes(admin.role);

// Salaries, bank details and settlements: HQ and the Accounts team.
export const seesPay = (admin) => isHQ(admin) || admin.role === "ACCOUNTS";

// Company/site filter for records that store `company` and `clientSite`.
// Site HR always gets their own site, whatever the query string says.
export const siteFilter = (admin, { company, clientSite } = {}) => {
  if (!seesPay(admin)) {
    if (!admin.assignedCompany || !admin.assignedSite?.trim()) {
      throw new HttpError(403, "Your account does not have a valid site assignment");
    }

    return { company: admin.assignedCompany, clientSite: admin.assignedSite };
  }

  const filter = {};
  if (company) filter.company = String(company);
  if (clientSite) filter.clientSite = String(clientSite);
  return filter;
};

export const toEmployeeFilter = ({ company, clientSite }) => ({
  ...(company && { "employmentDetails.company": company }),
  ...(clientSite && { "employmentDetails.clientSite": clientSite }),
});

// Active, approved employee the signed-in admin may work with.
export const findScopedEmployee = async (admin, id) => {
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) {
    throw new HttpError(400, "Please select a valid employee");
  }

  const employee = await Employee.findOne({
    _id: id,
    isActive: true,
    status: "APPROVED",
    ...toEmployeeFilter(siteFilter(admin)),
  });

  if (!employee) {
    throw new HttpError(404, "Active, approved employee not found in your scope");
  }

  return employee;
};

// Employee details copied onto each record, as Attendance already does.
export const employeeSnapshot = (employee) => ({
  employee: employee._id,
  employeeId: employee.employeeId,
  employeeName: employee.personalDetails?.name || "Unknown",
  company: employee.employmentDetails.company,
  clientSite: employee.employmentDetails.clientSite,
});

export const assertObjectId = (id) => {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid record ID");
};
