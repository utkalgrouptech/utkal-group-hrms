// Who reports to whom. Site HR sets it for their own site.
import Employee from "../models/Employee.js";
import { HttpError, handle } from "../utils/http.js";
import { findScopedEmployee, siteFilter, toEmployeeFilter } from "../utils/scope.js";

const WORKING = { isActive: true, status: "APPROVED" };

export const getTeam = handle(async (req, res) => {
  const people = await Employee.find({ ...WORKING, ...toEmployeeFilter(siteFilter(req.admin, req.query)) })
    .select("employeeId personalDetails.name employmentDetails.designation employmentDetails.company employmentDetails.clientSite reportsTo")
    .populate("reportsTo", "personalDetails.name employmentDetails.clientSite isActive")
    .sort({ "personalDetails.name": 1 })
    .lean();

  res.json({
    success: true,
    people: people.map(({ _id, employeeId, personalDetails, employmentDetails: job = {}, reportsTo: manager }) => ({
      _id,
      employeeId,
      name: personalDetails?.name || "Unknown",
      designation: job.designation || "",
      company: job.company,
      clientSite: job.clientSite,
      // Someone who left no longer leads a team.
      manager: manager?.isActive
        ? { _id: manager._id, name: manager.personalDetails?.name || "Unknown", clientSite: manager.employmentDetails?.clientSite }
        : null,
    })),
  });
});

export const setManager = handle(async (req, res) => {
  const employee = await findScopedEmployee(req.admin, req.params.id);
  const name = employee.personalDetails.name;
  if (!req.body.manager) {
    await Employee.updateOne({ _id: employee._id }, { reportsTo: null });
    return res.json({ success: true, message: `${name} reports to nobody now` });
  }

  const manager = await findScopedEmployee(req.admin, req.body.manager);
  // Going up from the new manager must never lead back to this person.
  const seen = new Set();
  for (let person = manager; person; person = await Employee.findById(person.reportsTo).select("reportsTo").lean()) {
    if (employee._id.equals(person._id)) {
      throw new HttpError(
        409,
        employee._id.equals(manager._id)
          ? "A person cannot report to themselves"
          : `${manager.personalDetails.name} is in the team of ${name}, so it cannot be the other way round`
      );
    }
    if (!person.reportsTo || seen.has(String(person._id))) break;
    seen.add(String(person._id));
  }

  await Employee.updateOne({ _id: employee._id }, { reportsTo: manager._id });
  res.json({ success: true, message: `${name} now reports to ${manager.personalDetails.name}` });
});
