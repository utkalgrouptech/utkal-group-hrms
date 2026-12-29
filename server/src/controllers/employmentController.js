// Changes to an approved employee: corrected details and transfers. HQ only.
import mongoose from "mongoose";
import { COMPANY_CODES } from "../config/companies.js";
import { EMPLOYMENT_TYPES, employmentType } from "../config/workOptions.js";
import Attendance from "../models/Attendance.js";
import Deduction from "../models/Deduction.js";
import Duty from "../models/Duty.js";
import Employee from "../models/Employee.js";
import Exit from "../models/Exit.js";
import Leave from "../models/Leave.js";
import Overtime from "../models/Overtime.js";
import Payslip from "../models/Payslip.js";
import Task from "../models/Task.js";
import { findApplicationProblem } from "../services/applicationCheck.js";
import { addHistory, jobChanges } from "../services/employeeHistory.js";
import { dateInWords } from "../utils/dateInWords.js";
import { HttpError, handle } from "../utils/http.js";
import { whatsappNumber } from "../utils/phone.js";
import { isValidDate, joiningDate, todayIST } from "../utils/dates.js";

const ADDRESS = [
  ["address", "address"],
  ["city", "city"],
  ["district", "district"],
  ["state", "state"],
  ["pin", "PIN"],
  ["phoneNo", "phone"],
];

// What HQ can correct after approval. Company, site and designation change
// through a transfer, so their dates are kept.
const FIELDS = {
  "personalDetails.name": "Name",
  "personalDetails.fatherMotherSpouseName": "Son / Daughter / Wife of",
  "personalDetails.dob": "Date of birth",
  "personalDetails.dateOfJoining": "Date of joining",
  "personalDetails.bloodGroup": "Blood group",
  "personalDetails.nextKin.name": "Next of kin",
  "personalDetails.nextKin.relationship": "Next of kin relationship",
  "personalDetails.nextKin.address": "Next of kin address",
  "employmentDetails.employmentType": "Employment type",
  "otherDetails.personalEmailAddress": "Personal email",
  whatsappNumber: "WhatsApp number",
  ...Object.fromEntries(
    ["present", "permanent"].flatMap((kind) =>
      ADDRESS.map(([key, label]) => [
        `addresses.${kind}.${key}`,
        `${kind === "present" ? "Present" : "Permanent"} ${label}`,
      ])
    )
  ),
};
const DATES = ["personalDetails.dob", "personalDetails.dateOfJoining"];
const ID_TYPES = ["Aadhaar Card", "PAN Card"];

const asText = (field, value) =>
  DATES.includes(field)
    ? value
      ? new Date(value).toISOString().slice(0, 10)
      : ""
    : String(value ?? "");

const findApproved = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid employee ID");
  const employee = await Employee.findOne({ _id: id, status: "APPROVED" });
  if (!employee) throw new HttpError(404, "Approved employee not found");
  return employee;
};

const cleanText = (value, label, limit = 300) => {
  if (typeof value !== "string") throw new HttpError(400, `${label} must be text`);
  const text = value.trim();
  if (text.length > limit) throw new HttpError(400, `${label} is too long`);
  return text;
};

export const correctDetails = handle(async (req, res) => {
  const employee = await findApproved(req.params.id);
  const { fields, identity = {}, note = "" } = req.body;

  if (!fields || typeof fields !== "object" || !identity || typeof identity !== "object") {
    throw new HttpError(400, "Please provide the details to change");
  }
  const changes = [];

  for (const [field, value] of Object.entries(fields)) {
    const label = Object.hasOwn(FIELDS, field) && FIELDS[field];
    if (!label) throw new HttpError(400, "Some of these details cannot be changed here");

    const text = cleanText(value, label);
    const before = asText(field, employee.get(field));
    if (text === before) continue;
    if (DATES.includes(field) && !isValidDate(text)) {
      throw new HttpError(400, `${label} is not a valid date`);
    }
    if (field === "whatsappNumber" && text && !whatsappNumber(text)) {
      throw new HttpError(400, "The WhatsApp number must have 10 digits");
    }
    if (field === "employmentDetails.employmentType") {
      if (!Object.hasOwn(EMPLOYMENT_TYPES, text)) throw new HttpError(400, "Please choose the employment type");
      employee.set(field, text);
      changes.push({ label, from: employmentType(before), to: employmentType(text) });
      continue;
    }
    if (field === "personalDetails.name" && !text) throw new HttpError(400, "Name is required");

    employee.set(field, text);
    changes.push({ label, from: before, to: text });
  }

  for (const [type, value] of Object.entries(identity)) {
    if (!ID_TYPES.includes(type)) throw new HttpError(400, "This ID cannot be changed here");
    const idNumber = cleanText(value, type, 40);
    const saved = employee.otherDetails.identityDocuments.find((d) => d.documentType === type);
    if (idNumber === (saved?.idNumber || "")) continue;

    if (saved) saved.idNumber = idNumber;
    else employee.otherDetails.identityDocuments.push({ documentType: type, idNumber });
    // The numbers themselves stay out of the history.
    changes.push({ label: `${type} number`, from: "", to: "Updated" });
  }

  if (!changes.length) throw new HttpError(400, "Nothing was changed");

  const changed = (label) => changes.some((change) => change.label === label);
  if (changed(FIELDS["personalDetails.dob"])) {
    employee.personalDetails.dateOfBirthWords = dateInWords(employee.personalDetails.dob);
  }

  // The same checks as a new application: required details, age, duplicates.
  const problem = await findApplicationProblem(employee);
  if (problem) throw new HttpError(400, problem);

  if (changed(FIELDS["personalDetails.dateOfJoining"])) {
    const joined = joiningDate(employee);
    const left = employee.earlierService.at(-1)?.left || "";
    if (joined <= left) {
      throw new HttpError(409, "The joining date must be after the last day of their earlier service");
    }
    const earlier = await Attendance.exists({
      employee: employee._id,
      attendanceDate: { $gt: left, $lt: joined },
    });
    if (earlier) {
      throw new HttpError(409, "Attendance is already marked before this joining date");
    }
  }

  addHistory(employee, req.admin, { type: "EDIT", note: cleanText(note, "Note"), changes });
  await employee.save();

  // Records show the name too. Finalized payslips stay as they were issued.
  if (changed(FIELDS["personalDetails.name"])) {
    const rename = { employeeName: employee.personalDetails.name };
    const mine = { employee: employee._id };
    await Promise.all([
      Attendance.updateMany(mine, rename),
      Leave.updateMany(mine, rename),
      Task.updateMany(mine, rename),
      Duty.updateMany(mine, rename),
      Overtime.updateMany(mine, rename),
      Deduction.updateMany(mine, rename),
      Payslip.updateMany({ ...mine, status: "DRAFT" }, rename),
      Exit.updateMany({ ...mine, status: "OPEN" }, rename),
    ]);
  }

  res.json({ success: true, message: "Employee details updated", employee });
});

export const transferEmployee = handle(async (req, res) => {
  const employee = await findApproved(req.params.id);
  if (!employee.isActive) throw new HttpError(409, "Only active employees can be transferred");

  const { company, effectiveDate } = req.body;
  if (!COMPANY_CODES.includes(company)) throw new HttpError(400, "Please select a company");
  const clientSite = cleanText(req.body.clientSite ?? "", "Client site", 120);
  const designation = cleanText(req.body.designation ?? "", "Designation", 120);
  const siteLocation = cleanText(req.body.siteLocation ?? "", "Site location", 200);
  const note = cleanText(req.body.reason ?? "", "Reason", 500);
  if (!clientSite || !designation) {
    throw new HttpError(400, "Client site and designation are required");
  }
  if (!note) throw new HttpError(400, "Please give a reason for the transfer");

  if (!isValidDate(effectiveDate)) throw new HttpError(400, "Please choose the transfer date");
  if (effectiveDate > todayIST()) {
    throw new HttpError(400, "Record the transfer on the day it starts, not earlier");
  }
  if (effectiveDate < joiningDate(employee)) {
    throw new HttpError(400, "The transfer cannot be before the joining date");
  }
  const last = employee.history.filter((entry) => entry.type === "TRANSFER").at(-1);
  if (last && effectiveDate < last.date) {
    throw new HttpError(409, `The last transfer was on ${last.date.split("-").reverse().join("-")}`);
  }

  const job = employee.employmentDetails;
  const previousJob = {
    company: job.company,
    clientSite: job.clientSite || "",
    siteLocation: job.siteLocation || "",
    designation: job.designation || "",
  };
  const next = { company, clientSite, siteLocation, designation };
  const changes = jobChanges(previousJob, next);
  if (!changes.length) throw new HttpError(400, "Nothing was changed");

  if (await Exit.exists({ employee: employee._id, status: { $in: ["OPEN", "SETTLED"] } })) {
    throw new HttpError(409, "This employee is leaving, so they cannot be transferred");
  }
  const locked = await Payslip.exists({
    employee: employee._id,
    month: { $gte: effectiveDate.slice(0, 7) },
    status: { $in: ["FINALIZED", "PAID"] },
  });
  if (locked) {
    throw new HttpError(
      409,
      "A payslip from that month on is already finalized. Choose a later date or reopen it in Payroll."
    );
  }

  Object.entries(next).forEach(([key, value]) => employee.set(`employmentDetails.${key}`, value));
  addHistory(employee, req.admin, { type: "TRANSFER", date: effectiveDate, note, changes });
  employee.history.at(-1).previousJob = previousJob;
  await employee.save();

  // Records from the transfer date on belong to the new site.
  const site = { company, clientSite };
  const mine = { employee: employee._id };
  await Promise.all([
    Attendance.updateMany({ ...mine, attendanceDate: { $gte: effectiveDate } }, site),
    Leave.updateMany({ ...mine, endDate: { $gte: effectiveDate } }, site),
    Task.updateMany({ ...mine, status: { $ne: "DONE" } }, site),
    // The duty place belongs to the old site
    Duty.updateMany({ ...mine, date: { $gte: effectiveDate } }, { ...site, post: "" }),
    Overtime.updateMany({ ...mine, date: { $gte: effectiveDate } }, site),
    Deduction.updateMany({ ...mine, status: { $in: ["PENDING", "APPROVED"] } }, site),
    Payslip.updateMany(
      { ...mine, status: "DRAFT", month: { $gte: effectiveDate.slice(0, 7) } },
      { ...site, designation }
    ),
  ]);

  res.json({ success: true, message: "Transfer recorded", employee });
});
