import Employee from "../models/Employee.js";
import { todayIST } from "../utils/dates.js";

const MINIMUM_AGE = 18;

const day = (value) => (value ? new Date(value).toISOString().slice(0, 10) : "");
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// "2000-05-31" + 18 -> "2018-05-31". Good enough to compare as text.
const addYears = (date, years) =>
  `${String(Number(date.slice(0, 4)) + years).padStart(4, "0")}${date.slice(4)}`;

const detailsProblem = (employee) => {
  const { dob, dateOfJoining } = employee.personalDetails;
  const missing = [
    ["Date of Birth", dob],
    ["Date of Joining", dateOfJoining],
    ["Designation", employee.employmentDetails?.designation?.trim()],
    ["Phone Number (present address)", employee.addresses?.present?.phoneNo?.trim()],
  ]
    .filter(([, value]) => !value)
    .map(([label]) => label);

  if (missing.length) return `Please fill in: ${missing.join(", ")}`;

  const born = day(dob);
  const joining = day(dateOfJoining);
  const today = todayIST();

  if (born >= today || born < "1900-01-01") return "Please check the date of birth";
  if (joining > addYears(today, 1)) {
    return "The date of joining cannot be more than a year from now";
  }
  if (joining < addYears(born, MINIMUM_AGE)) {
    return `The employee must be at least ${MINIMUM_AGE} years old on the date of joining`;
  }
  return "";
};

// Another active employee or waiting application for the same person: the same
// ID document number, or the same name, date of birth and parent or spouse.
const findDuplicate = (employee) => {
  const { name, dob, fatherMotherSpouseName } = employee.personalDetails;
  const sameText = (text) =>
    new RegExp(`^\\s*${text.trim().split(/\s+/).map(escapeRegex).join("\\s+")}\\s*$`, "i");

  const matches = (employee.otherDetails?.identityDocuments || []).flatMap((item) => {
    const characters = String(item.idNumber || "").replace(/[^a-z0-9]/gi, "");
    if (characters.length < 5) return [];
    return {
      "otherDetails.identityDocuments": {
        $elemMatch: {
          documentType: item.documentType,
          idNumber: new RegExp(`^[^a-z0-9]*${[...characters].join("[^a-z0-9]*")}[^a-z0-9]*$`, "i"),
        },
      },
    };
  });

  if (fatherMotherSpouseName?.trim()) {
    matches.push({
      "personalDetails.name": sameText(name),
      "personalDetails.dob": dob,
      "personalDetails.fatherMotherSpouseName": sameText(fatherMotherSpouseName),
    });
  }
  if (!matches.length) return null;

  return Employee.findOne({
    _id: { $ne: employee._id },
    isActive: true,
    status: { $nin: ["DRAFT", "REJECTED"] },
    $or: matches,
  }).select("employeeId employmentDetails.company employmentDetails.clientSite");
};

// The same, and what is asked only since people were first added
export const findSubmissionProblem = async (employee) =>
  (await findApplicationProblem(employee)) ||
  (employee.employmentDetails?.employmentType ? "" : "Please choose the employment type");

// Why this application cannot be submitted yet, or "" when it is ready.
export const findApplicationProblem = async (employee) => {
  const problem = detailsProblem(employee);
  if (problem) return problem;

  const duplicate = await findDuplicate(employee);
  if (!duplicate) return "";

  const { company, clientSite } = employee.employmentDetails;
  const sameSite =
    duplicate.employmentDetails.company === company &&
    duplicate.employmentDetails.clientSite === clientSite;

  // Site HR may not see other sites, so only say where to ask.
  return sameSite
    ? `This person is already registered at your site${duplicate.employeeId ? ` as ${duplicate.employeeId}` : ""}`
    : "This person is already registered at another site. Please contact HQ";
};
