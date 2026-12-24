import { companyName } from "../config/companies.js";

// Adds one line to the employee's history. `changes` is [{ label, from, to }].
export const addHistory = (employee, admin, { type, date = "", note = "", changes = [] }) => {
  employee.history.push({ type, date, note, changes, by: admin._id, byName: admin.name });
};

// Joining papers keep the company, site and designation the person joined with,
// even after a transfer.
export const jobAtJoining = (employee) => {
  const job = employee.employmentDetails || {};
  const first = (employee.history || []).find((entry) => entry.type === "TRANSFER");
  return first?.previousJob ? { ...job, ...first.previousJob } : job;
};

export const jobChanges = (from, to) =>
  [
    ["Company", companyName(from.company), companyName(to.company)],
    ["Client site", from.clientSite, to.clientSite],
    ["Site location", from.siteLocation, to.siteLocation],
    ["Designation", from.designation, to.designation],
  ]
    .filter(([, before, after]) => (before || "") !== (after || ""))
    .map(([label, before, after]) => ({ label, from: before || "", to: after || "" }));
