// Test records for trying out every part of the HRMS on this computer.
//
//   npm run test-data:add      creates them through the running API
//   npm run test-data:remove   deletes only what "add" or "load" created
//   npm run test-data:save     copies them to test-data.json, to share in Git
//   npm run test-data:load     puts that copy into an empty database
//
// Needs in server/.env: DEV_ADMIN_EMAIL, DEV_ADMIN_PASSWORD (Super Admin) and
// TEST_HR_PASSWORD (used for every test Site HR login). Local databases only.
import "dotenv/config";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { COMPANIES } from "../src/config/companies.js";
import { REQUIRED_EMPLOYEE_DOCUMENTS } from "../src/config/requiredDocuments.js";
import { generateJoiningKitPdf } from "../src/services/joiningKitService.js";
import { dateInWords } from "../src/utils/dateInWords.js";
import { todayIST } from "../src/utils/dates.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const { MONGODB_URI = "", DEV_ADMIN_EMAIL, DEV_ADMIN_PASSWORD, TEST_HR_PASSWORD } = process.env;
const API = process.env.TEST_API_URL || `http://localhost:${process.env.PORT || 5000}/api`;
// Remembers what was created. "*.local" files are ignored by Git.
const STATE_FILE = process.env.TEST_STATE_FILE || path.join(here, "test-data.local");
const UPLOADS = process.env.TEST_UPLOADS_DIR || path.join(here, "../uploads/employees");

const stop = (message) => {
  console.error(message);
  process.exit(1);
};
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(MONGODB_URI)) {
  stop("Stopped: test data can only be used with a database on this computer.");
}

// ---------- helpers ----------

const request = async (token, method, url, body) => {
  const isForm = body instanceof FormData;
  const response = await fetch(API + url, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && !isForm && { "Content-Type": "application/json" }),
    },
    body: isForm ? body : body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${method} ${url}: ${response.status} ${data.message || ""}`);
  }
  return data;
};

const login = async (email, password) =>
  (await request(null, "POST", "/auth/login", { email, password })).token;

// Runs a few jobs at a time so the computer stays responsive.
const inParallel = async (items, limit, job) => {
  const queue = items.map((item, index) => [item, index]);
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (queue.length) await job(...queue.shift());
    })
  );
};

const addDays = (date, days) =>
  new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
const isSunday = (date) => new Date(date).getUTCDay() === 0;
// Same "random" number for the same input, so every run gives the same data.
const chance = (text) => {
  let hash = 2166136261;
  for (const letter of text) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
};

// ---------- the test people ----------

const MEN = "Rakesh Suresh Bikash Manoj Deepak Santosh Ajay Prakash Rajesh Dillip Sanjay Ramesh Ashok Pradeep Tapan Biswajit Subrat Niranjan Kailash Hemanta Sarat Gopal Jitendra Umesh Debasis".split(" ");
const WOMEN = "Sunita Priyanka Ananya Lipika Mamata Sasmita Rashmi Puja Kabita Swati Madhusmita Itishree Barsha".split(" ");
const SURNAMES = "Sahoo Behera Nayak Mohanty Pradhan Das Rout Swain Patra Jena Barik Sethi Mishra Panda Biswal Parida Lenka".split(" ");
const JOBS = [
  ["Security Guard", 12000],
  ["Security Supervisor", 16000],
  ["Housekeeping Staff", 11000],
  ["Electrician", 15000],
  ["Office Executive", 18000],
  ["HR Executive", 22000],
  ["Site Engineer", 28000],
];
const TOWNS = [
  ["Bhubaneswar", "Khordha", "751001"],
  ["Cuttack", "Cuttack", "753001"],
  ["Angul", "Angul", "759122"],
  ["Rourkela", "Sundargarh", "769001"],
  ["Sambalpur", "Sambalpur", "768001"],
  ["Paradip", "Jagatsinghpur", "754142"],
];
const OTHER_STATUSES = ["DRAFT", "SUBMITTED", "UNDER_VERIFICATION", "CORRECTION_REQUIRED", "REJECTED"];

const today = todayIST();
const thisMonth = today.slice(0, 7);
const lastMonth = addDays(`${thisMonth}-01`, -1).slice(0, 7);

const buildPeople = () => {
  const people = [];
  const add = (company, status, extra = {}) => people.push({ company, status, ...extra });

  for (const [index, { code }] of COMPANIES.entries()) {
    if (code === "UTKAL") {
      for (let n = 0; n < 5; n++) add(code, "APPROVED");
      add(code, "APPROVED", { joined: `${lastMonth}-16` }); // joined mid-month
      add(code, "APPROVED", { leaves: true }); // deactivated at the end
      add(code, "DRAFT", { almostEmpty: true });
      add(code, "DRAFT");
      OTHER_STATUSES.slice(1).forEach((status) => add(code, status));
      add(code, "SUBMITTED");
      add(code, "UNDER_VERIFICATION");
    } else {
      add(code, "APPROVED");
      add(code, "APPROVED", { withException: code === "USL" });
      add(code, OTHER_STATUSES[index % OTHER_STATUSES.length]);
    }
  }

  return people.map((person, index) => {
    const first = index % (MEN.length + WOMEN.length);
    const female = first >= MEN.length;
    const surname = SURNAMES[index % SURNAMES.length];
    const [designation, basic] = JOBS[index % JOBS.length];
    return {
      ...person,
      index,
      female,
      surname,
      name: `${female ? WOMEN[first - MEN.length] : MEN[first]} ${surname}`,
      designation,
      basic,
      town: TOWNS[index % TOWNS.length],
      joined: person.joined || `2026-0${1 + (index % 9)}-${String(1 + (index % 27)).padStart(2, "0")}`,
      dob: `19${75 + (index % 24)}-${String(1 + (index % 12)).padStart(2, "0")}-${String(1 + (index % 20)).padStart(2, "0")}`,
    };
  });
};

const joiningForm = (person, site) => {
  const { index, name, surname, female, town, joined, dob, designation } = person;
  // Never a real person's details: every ID and phone number is a dummy.
  const phone = `90000${String(index).padStart(5, "0")}`;
  const address = { address: `Plot ${10 + index}, Sample Road`, city: town[0], district: town[1], state: "Odisha", pin: town[2], phoneNo: phone };
  const father = `${MEN[(index + 7) % MEN.length]} ${surname}`;
  const married = index % 3 !== 0;
  const age = Number(today.slice(0, 4)) - Number(dob.slice(0, 4));

  if (person.almostEmpty) {
    return { personalDetails: { name, aliases: "Test record" }, employmentDetails: { designation } };
  }

  return {
    personalDetails: {
      name,
      aliases: "Test record",
      fatherMotherSpouseName: father,
      dateOfJoining: joined,
      bloodGroup: ["O+", "A+", "B+", "AB+", "O-"][index % 5],
      dob,
      dateOfBirthWords: dateInWords(dob),
      birthPlace: town[0],
      state: "Odisha",
      nationality: "Indian",
      religion: ["Hindu", "Christian", "Muslim"][index % 9 === 4 ? 1 : index % 9 === 7 ? 2 : 0],
      category: ["General", "OBC", "SC", "ST"][index % 4],
      identificationMarks: "Mole on left hand",
      nextKin: { name: father, relationship: "Father", address: `Plot ${10 + index}, Sample Road, ${town[0]}` },
    },
    addresses: { present: address, permanent: address },
    educationDetails: [
      { institution: "Sample High School", degreeExamPassed: "Matriculation", from: "2005-04-01", to: "2007-03-31", durationOfCourse: "2 years", majorSubject: "General", percentageOfMarks: String(55 + (index % 30)) },
      ...(index % 2 ? [{ institution: "Sample College", degreeExamPassed: "Higher Secondary", from: "2007-06-01", to: "2009-03-31", durationOfCourse: "2 years", majorSubject: "Science", percentageOfMarks: String(50 + (index % 35)) }] : []),
    ],
    trainingMemberships: index % 3 === 0 ? [{ institution: "Sample Training Institute", natureOfTrainingMembership: "Fire and safety", durationOfTraining: "1 month" }] : [],
    languagesKnown: [
      { language: "Odia", speak: true, read: true, write: true },
      { language: "Hindi", speak: true, read: true, write: index % 2 === 0 },
      { language: "English", speak: index % 2 === 0, read: true, write: index % 2 === 0 },
    ],
    previousEmployments: index % 2 ? [{ employerName: "Sample Services", address: "Cuttack", from: "2019-01-01", to: "2023-12-31", lastSalaryDrawnCTC: "150000", natureOfWork: designation, reasonForLeaving: "Better opportunity" }] : [],
    familyDetails: {
      spouse: married ? { name: `${(female ? MEN : WOMEN)[index % 13]} ${surname}`, dob: "1990-05-10", dateOfMarriage: "2015-02-14", sex: female ? "Male" : "Female", qualification: "Graduate", occupation: "Private service" } : {},
      children: married && index % 2 ? [{ name: `${MEN[(index + 3) % 25]} ${surname}`, dob: "2017-08-20", sex: "Male", qualification: "School", occupation: "Student", address: town[0] }] : [],
      parentsAndDependents: [{ name: father, dob: "1955-01-01", sex: "Male", relationship: "Father", qualification: "Matriculation", occupation: "Farmer", address: town[0] }],
    },
    otherDetails: {
      identityDocuments: [
        { documentType: "PAN Card", idNumber: `TEST${String(index).padStart(5, "0")}`, dateOfIssue: "2015-01-01", placeOfIssue: "Odisha", countryOfIssue: "India" },
        ...(index % 2 ? [{ documentType: "Driving License", idNumber: `TEST-DL-${index}`, dateOfIssue: "2018-06-01", validUpto: "2038-05-31", placeOfIssue: town[0], countryOfIssue: "India" }] : []),
      ],
      hobbiesInterests: ["Cricket", "Reading", "Music", "Gardening"][index % 4],
      awardsAchievements: index % 5 === 0 ? "Best Employee award" : "",
      personalEmailAddress: `test.employee${index}@example.com`,
      declarationAccepted: true,
    },
    employmentDetails: { ...site, joinedAt: joined, designation, employmentType: ["FULL_TIME", "FULL_TIME", "CONTRACT", "PART_TIME", "FREELANCE"][index % 5], siteLocation: town[0], offerLetterDate: addDays(joined, -10), offerLetterAcceptance: true },
    policyAcceptance: { termsAndConditions: true, leavePolicy: true, dutyAndOvertimePolicy: true, penaltiesAndPunishmentPolicy: true, acceptanceDate: joined, penaltiesDate: joined },
    assetsIssued: [["ID Card", ""], ["Paint", "32"], ["Shirt", "40"], ["Safety Shoe", "8"], ["Safety Helmet", "Free"], ["Safety Goggles", "Free"], ["Safety Mask", "Free"]].map(([product, size]) => ({ product, size, pair: "1", status: "New", confirmation: "Received" })),
    assetDeclaration: { receivedDate: joined },
    employeeDeclaration: { noBribe: true, noCriminalCase: true, noAlcoholOrDrugs: true, declarationDate: joined, parentName: father, age: String(age), residentialAddress: `Plot ${10 + index}, Sample Road, ${town[0]}` },
  };
};

const checklist = ({ index }) => ({ joiningForm: true, employeeDetailsServiceRecord: true, termsAndConditionAcceptance: true, annexure1: true, penaltiesAndPunishmentAcceptance: true, ppeAndUniformAcceptance: true, acceptanceOfPolicies: true, exitForm: false, employeeDocuments: true, aadhaarCardCopy: true, panCardCopy: index % 2 === 0, passportPhotographs: true, bankDetailProof: true, educationCertificateCopy: true, medicalFitnessCertificate: index % 3 === 0, policeVerification: index % 3 !== 1, selfDeclaration: true, offerLetterAcceptanceCopy: true, inductionRegistrationFeeStructure: true, salaryBreakupSheet: true, annexureDetails: true, leaveCriteria: true });

const FILES = {
  "Aadhaar Front": "aadhaar-front.png",
  "Aadhaar Back": "aadhaar-back.png",
  "Bank Details": "bank-details.png",
  "Self Declaration": "self-declaration.png",
  "Employee Signature": "signature.png",
};

const uploadDocument = (token, id, documentName, person) => {
  const file = documentName === "Photograph" ? `photo-${(person.index % 2) * 2 + (person.female ? 2 : 1)}.jpg` : FILES[documentName];
  const form = new FormData();
  form.append("documentName", documentName);
  const type = file.endsWith(".jpg") ? "image/jpeg" : "image/png";
  form.append("document", new Blob([fs.readFileSync(path.join(here, "test-files", file))], { type }), file);
  return request(token, "POST", `/employees/${id}/documents`, form);
};

// ---------- add ----------

const createEmployee = async (hq, hr, person, state, save) => {
  const form = joiningForm(person, hr.site);
  const { employee } = await request(hr.token, "POST", "/employees", form);
  const id = employee._id;
  person.id = id;
  state.employees.push(id);
  save();

  const names = REQUIRED_EMPLOYEE_DOCUMENTS.map((document) => document.name);
  // Drafts are left unfinished so Edit has something to complete.
  const toUpload = person.almostEmpty ? [] : person.status === "DRAFT" ? names.slice(0, 3) : names;
  for (const name of toUpload) await uploadDocument(hr.token, id, name, person);
  if (person.status === "DRAFT") return;

  await request(hr.token, "PATCH", `/employees/${id}/submit`);
  if (person.status === "SUBMITTED") return;

  await request(hq, "PATCH", `/employees/${id}/verify`);
  const { documents } = await request(hq, "GET", `/employees/${id}/documents`);
  const review = (document, status, remarks) =>
    request(hq, "PATCH", `/employees/${id}/documents/${document._id}/status`, { status, remarks });

  if (person.status === "UNDER_VERIFICATION") {
    for (const document of documents.slice(0, person.index % 4)) await review(document, "VERIFIED");
    return;
  }
  if (person.status === "REJECTED") {
    await request(hq, "PATCH", `/employees/${id}/reject`, { rejectionReason: "Details do not match the documents provided." });
    return;
  }
  if (person.status === "CORRECTION_REQUIRED") {
    const bank = documents.find((document) => document.documentName === "Bank Details");
    await review(bank, "REJECTED", "The account number is not readable.");
    await request(hq, "PATCH", `/employees/${id}/request-correction`, { remarks: "Please upload a clear copy of the bank details." });
    return;
  }

  await request(hq, "PATCH", `/employees/${id}/checklist`, checklist(person));
  const verified = person.withException ? documents.slice(1) : documents;
  for (const document of verified) await review(document, "VERIFIED");
  const result = await request(hq, "PATCH", `/employees/${id}/approve`, {
    exceptionReason: person.withException ? "Original to be shown at the site within a week." : undefined,
  });
  person.employeeId = result.employee?.employeeId;
};

const addLeaves = async (hq, hr, person, order) => {
  const plan = [
    [["EARNED", `${lastMonth}-10`, `${lastMonth}-12`, "Family function", "APPROVED"], ["CASUAL", addDays(today, 5), addDays(today, 6), "Personal work", "PENDING"]],
    [["SICK", `${lastMonth}-18`, `${lastMonth}-18`, "Fever", "APPROVED"], ["EARNED", addDays(today, 1), addDays(today, 9), "Going to native place", "REJECTED"]],
    [["UNPAID", `${lastMonth}-20`, `${lastMonth}-21`, "Personal work", "APPROVED"], ["SICK", addDays(today, 2), addDays(today, 2), "Medical check-up", "CANCELLED"]],
    [["CASUAL", addDays(today, -2), addDays(today, order % 8 === 3 ? 0 : -1), "Festival at home", "APPROVED"]],
  ][order % 4];

  person.leave = [];
  for (const [type, startDate, endDate, reason, status] of plan) {
    if (startDate < person.joined) continue;
    const ask = (kind) =>
      request(hr.token, "POST", "/leaves", { employee: person.id, type: kind, startDate, endDate, reason });
    // Early in the year there may not be enough paid leave yet.
    const { leave } = await ask(type).catch((error) => {
      if (/paid leave/.test(error.message)) return ask("UNPAID");
      throw error;
    });
    if (status === "CANCELLED") await request(hr.token, "PATCH", `/leaves/${leave._id}/cancel`, {});
    if (status === "APPROVED" || status === "REJECTED") {
      await request(hq, "PATCH", `/leaves/${leave._id}/review`, { status, remarks: status === "REJECTED" ? "Site is short of staff in this period." : "" });
    }
    if (status === "APPROVED") person.leave.push([startDate, endDate]);
  }
};

const TASKS = ["Collect ID card from HR", "Complete fire safety training", "Submit PAN card copy", "Check first-aid boxes", "Update visitor register", "Attend monthly site meeting"];
const addTasks = async (hr, person, order) => {
  const offsets = [-5, 0, 3, -1, 7, 14];
  for (const extra of order % 2 ? [0] : [0, 1]) {
    const n = order + extra * 3;
    const dueDate = addDays(today, offsets[(n + extra * 2) % 6]);
    const { task } = await request(hr.token, "POST", "/tasks", {
      employee: person.id,
      title: TASKS[n % TASKS.length],
      description: "Test task",
      priority: ["HIGH", "MEDIUM", "LOW"][n % 3],
      status: ["TO_DO", "IN_PROGRESS", "DONE"][(n + extra) % 3],
      startDate: addDays(dueDate, -7),
      dueDate: dueDate < today ? today : dueDate,
    });
    // A new task cannot end in the past, so late ones are moved afterwards.
    if (dueDate < today) await request(hr.token, "PATCH", `/tasks/${task._id}`, { dueDate });
  }
};

const attendanceRecord = (person, date) => {
  if (isSunday(date)) return { employee: person.id, status: "WEEKLY_OFF" };
  if (person.leave.some(([start, end]) => start <= date && date <= end)) {
    return { employee: person.id, status: "LEAVE" };
  }
  const luck = chance(person.id.slice(-4) + person.name + date);
  if (luck < 0.04) return { employee: person.id, status: "ABSENT" };
  if (luck < 0.08) return { employee: person.id, status: "HALF_DAY", checkIn: "09:00", checkOut: "13:30" };
  const minutes = Math.floor(luck * 100) % 30;
  return { employee: person.id, status: "PRESENT", checkIn: `08:${30 + minutes}`, checkOut: `18:${String(minutes).padStart(2, "0")}` };
};

const addPayroll = async (hq, approved) => {
  // The last one has no salary, to show the "missing salary" message.
  for (const [order, person] of approved.slice(0, -1).entries()) {
    await request(hq, "PUT", `/payroll/salaries/${person.id}`, {
      basic: person.basic,
      hra: Math.round(person.basic * 0.25),
      otherAllowances: 1000 + (order % 3) * 500,
      professionalTax: person.basic >= 15000 ? 200 : 0,
      pfEnabled: order % 5 !== 4,
      esiEnabled: person.basic <= 16000,
    });
    // Made-up numbers. Every ninth person has none, to show the warnings.
    if (order % 9 === 8) continue;
    const number = String(order + 1).padStart(4, "0");
    await request(hq, "PUT", `/payroll/accounts/${person.id}`, {
      accountHolder: person.name,
      accountNumber: `0000000${number}`,
      ifsc: "TEST0000001",
      bankName: "Sample Bank",
      uan: `00000000${number}`,
      esiNumber: `000000${number}`,
    });
  }
  await request(hq, "POST", "/payroll/generate", { month: lastMonth });
  const { payslips } = await request(hq, "GET", `/payroll?month=${lastMonth}`);
  for (const [order, slip] of payslips.entries()) {
    if (order % 6 === 0) await request(hq, "PATCH", `/payroll/${slip._id}`, { bonus: 1000, remarks: "Performance bonus" });
    if (order % 6 === 1) await request(hq, "PATCH", `/payroll/${slip._id}`, { otherDeductions: 500, remarks: "Uniform replacement" });
  }
  // Roughly 40% paid, 30% finalized and 30% still draft.
  const ids = (test) => payslips.filter((_, order) => test(order % 10)).map((slip) => slip._id);
  await request(hq, "POST", "/payroll/status", { ids: ids((n) => n < 7), status: "FINALIZED" });
  await request(hq, "POST", "/payroll/status", { ids: ids((n) => n < 4), status: "PAID" });
};

// Duties for two weeks, last month's overtime, and one deduction of each kind.
const addDutiesAndDeductions = async (hq, approved) => {
  const { shifts } = await request(hq, "GET", "/duties/shifts");
  const posts = ["Main gate", "Tower B", "Loading bay", "Control room"];
  const days = { startDate: today, endDate: addDays(today, 13) };
  const active = approved.filter((person) => !person.leaves);
  await inParallel(posts, 2, async (post, order) => {
    const team = { employees: active.filter((_, index) => index % 4 === order).map((person) => person.id), ...days };
    await request(hq, "POST", "/duties/assign", { ...team, weekdays: [1, 2, 3, 4, 5, 6], shift: shifts[order % shifts.length]._id, post });
    await request(hq, "POST", "/duties/assign", { ...team, weekdays: [0], shift: "OFF" });
  });

  const { found } = await request(hq, "GET", `/overtime?month=${lastMonth}`);
  await request(hq, "POST", "/overtime", {
    records: found.filter((_, index) => index % 25 === 0).map(({ employee, date, hours }) => ({ employee, date, hours, reason: "Reliever came late" })),
  });

  const samples = [
    ["ADVANCE", "Festival advance", 6000, 6],
    ["FINE", "Left the post without telling anyone", 200, 1],
    ["UNIFORM", "Second pair of shoes", 850, 2],
    ["DAMAGE", "Broken radio set", 2400, 3],
  ];
  for (const [index, [kind, reason, amount, months]] of samples.entries()) {
    await request(hq, "POST", "/deductions", {
      employee: active[index].id, kind, reason, amount, months, startMonth: lastMonth, date: `${lastMonth}-28`, heard: true,
    });
  }
};

const add = async () => {
  if (fs.existsSync(STATE_FILE)) stop("Test data is already there. Run test-data:remove first.");
  if (!DEV_ADMIN_EMAIL || !DEV_ADMIN_PASSWORD || !TEST_HR_PASSWORD) {
    stop("Set DEV_ADMIN_EMAIL, DEV_ADMIN_PASSWORD and TEST_HR_PASSWORD in server/.env first.");
  }

  const hq = await login(DEV_ADMIN_EMAIL, DEV_ADMIN_PASSWORD);
  const numbers = () =>
    mongoose.connection.collection("employeecodeconfigs").find().project({ company: 1, nextNumber: 1 }).toArray()
      .then((rows) => Object.fromEntries(rows.map((row) => [row.company, row.nextNumber])));

  const state = { employees: [], admins: [], numbersBefore: await numbers() };
  const save = () => fs.writeFileSync(STATE_FILE, JSON.stringify(state));
  save();

  console.log("Site HR logins...");
  const { admins } = await request(hq, "GET", "/admins");
  const hrs = {};
  await inParallel(COMPANIES, 3, async ({ code, name }) => {
    const email = code === "UTKAL" ? "test.hr@utkalgroup.in" : `test.hr.${code.toLowerCase()}@utkalgroup.in`;
    let account = admins.find((admin) => admin.email === email);
    if (!account) {
      const site = code === "UTKAL" ? "Test Site" : `${name.split(" ").slice(0, 2).join(" ")} Site`;
      account = (await request(hq, "POST", "/admins", { name: `Test HR ${code}`, email, password: TEST_HR_PASSWORD, role: "HR", assignedCompany: code, assignedSite: site })).admin;
      state.admins.push(account.id);
      save();
    }
    hrs[code] = {
      token: await login(email, TEST_HR_PASSWORD),
      site: { company: account.assignedCompany, clientSite: account.assignedSite },
    };
  });

  console.log("Employees, documents and approvals...");
  const people = buildPeople();
  await inParallel(COMPANIES, 4, async ({ code }) => {
    for (const person of people.filter((item) => item.company === code)) {
      await createEmployee(hq, hrs[code], person, state, save);
    }
  });

  const approved = people.filter((person) => person.status === "APPROVED");
  console.log("Leave and tasks...");
  await inParallel(approved, 4, async (person, order) => {
    await addLeaves(hq, hrs[person.company], person, order);
    await addTasks(hrs[person.company], person, order);
  });

  console.log("Attendance...");
  const dates = [];
  for (let date = `${lastMonth}-01`; date <= today; date = addDays(date, 1)) dates.push(date);
  await inParallel(COMPANIES, 4, async ({ code }) => {
    const team = approved.filter((person) => person.company === code);
    for (const date of dates) {
      // Today is left open for UTKAL, so marking attendance can be tried.
      if (date === today && code === "UTKAL") continue;
      const records = team.filter((person) => person.joined <= date).map((person) => attendanceRecord(person, date));
      if (!records.length) continue;
      const result = await request(hrs[code].token, "POST", "/attendance/bulk", { attendanceDate: date, records });
      if (result.failedCount) throw new Error(`Attendance ${code} ${date}: ${result.failedRecords[0].reason}`);
    }
  });

  console.log(`Salaries and ${lastMonth} payslips...`);
  await addDutiesAndDeductions(hq, approved);
  await addPayroll(hq, approved);
  for (const person of approved.filter((item) => item.leaves)) {
    await request(hq, "PATCH", `/employees/${person.id}/deactivate`);
  }

  state.numbersAfter = await numbers();
  save();
  console.log(`Done: ${people.length} employees (${approved.length} approved), ${Object.keys(hrs).length} Site HR logins.`);
};

// ---------- remove ----------

const remove = async () => {
  if (!fs.existsSync(STATE_FILE)) stop("There is no test data to remove.");
  const state = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  const { ObjectId } = mongoose.Types;
  const employees = state.employees.map((id) => new ObjectId(id));
  const db = mongoose.connection;

  const records = await db.collection("employees").find({ _id: { $in: employees } }).toArray();
  for (const record of records) {
    const files = (record.uploadedDocuments || []).map((document) => path.join(UPLOADS, path.basename(document.filePath)));
    if (record.joiningKitPdfPath) files.push(path.join(here, "../uploads/joining-kits", path.basename(record.joiningKitPdfPath)));
    files.forEach((file) => fs.rmSync(file, { force: true }));
  }

  for (const name of [...RECORDS, "punches", "employeelogins"]) {
    const { deletedCount } = await db.collection(name).deleteMany({ employee: { $in: employees } });
    console.log(`${name}: ${deletedCount} removed`);
  }
  const people = await db.collection("employees").deleteMany({ _id: { $in: employees } });
  const admins = await db.collection("admins").deleteMany({ _id: { $in: state.admins.map((id) => new ObjectId(id)) } });
  console.log(`employees: ${people.deletedCount} removed\nSite HR logins: ${admins.deletedCount} removed`);

  // Give the employee numbers back, unless someone joined since.
  for (const [company, before] of Object.entries(state.numbersBefore)) {
    const after = state.numbersAfter?.[company];
    if (after && after !== before) {
      await db.collection("employeecodeconfigs").updateOne({ company, nextNumber: after }, { $set: { nextNumber: before } });
    }
  }
  fs.rmSync(STATE_FILE);
};

// ---------- save and load ----------
// scripts/test-data.json is a copy of the test records that is kept in Git, so
// everyone can test with the same data. It never holds passwords, and records
// that "add" did not create are left out.

const SNAPSHOT = path.join(here, "test-data.json");
const RECORDS = ["attendances", "leaves", "tasks", "salaries", "payslips", "payaccounts", "exits", "duties", "overtimes", "deductions"];
const { EJSON } = mongoose.mongo.BSON;
const byText = (rows) => rows.map((row) => `  ${EJSON.stringify(row)}`).join(",\n");

const saveSnapshot = async () => {
  if (!fs.existsSync(STATE_FILE)) stop("There is no test data to save. Run test-data:add first.");
  const state = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  const db = mongoose.connection;
  const ids = state.employees.map((id) => new mongoose.Types.ObjectId(id));

  const data = {
    admins: await db
      .collection("admins")
      .find({ $or: [{ role: "SUPER_ADMIN" }, { email: /^test\./ }] })
      .project({ password: 0 })
      .toArray(),
    employees: await db.collection("employees").find({ _id: { $in: ids } }).toArray(),
  };
  for (const name of RECORDS) {
    data[name] = await db.collection(name).find({ employee: { $in: ids } }).toArray();
  }
  // A link to a salary slip works without a login, so it is never shared
  data.payslips.forEach((slip) => { delete slip.shareToken; delete slip.shareUntil; });
  data.shifts = await db.collection("shifts").find().toArray();

  // Only the sample pictures may be shared, never a file someone uploaded.
  for (const employee of data.employees) {
    for (const document of employee.uploadedDocuments || []) {
      const sample = path.join(here, "test-files", path.basename(document.fileName));
      const file = path.join(UPLOADS, path.basename(document.filePath));
      if (!fs.existsSync(sample) || !fs.readFileSync(sample).equals(fs.readFileSync(file))) {
        stop(`Stopped: ${employee.personalDetails?.name} has an uploaded file that is not a sample.`);
      }
    }
  }

  const parts = Object.entries(data).map(([name, rows]) => `"${name}": [\n${byText(rows)}\n]`);
  parts.push(`"numbers": ${JSON.stringify(state.numbersAfter)}`, `"numbersBefore": ${JSON.stringify(state.numbersBefore)}`);
  fs.writeFileSync(SNAPSHOT, `{\n${parts.join(",\n")}\n}\n`);
  console.log(`Saved ${data.employees.length} employees to scripts/test-data.json`);
};

const load = async () => {
  if (!DEV_ADMIN_EMAIL || !DEV_ADMIN_PASSWORD || !TEST_HR_PASSWORD) {
    stop("Set DEV_ADMIN_EMAIL, DEV_ADMIN_PASSWORD and TEST_HR_PASSWORD in server/.env first.");
  }
  const db = mongoose.connection;
  if (await db.collection("employees").countDocuments()) {
    stop("Stopped: this database already has employees. Load works only on an empty one.");
  }

  let content = fs.readFileSync(SNAPSHOT, "utf8");
  const state = { employees: [], admins: [] };

  // Logins first. One that already exists here is kept and linked instead.
  for (const saved of EJSON.parse(content).admins) {
    const isSuper = saved.role === "SUPER_ADMIN";
    const email = isSuper ? DEV_ADMIN_EMAIL.trim().toLowerCase() : saved.email;
    const existing = await db.collection("admins").findOne({ email });
    if (existing) {
      content = content.replaceAll(String(saved._id), String(existing._id));
      continue;
    }
    const password = await bcrypt.hash(isSuper ? DEV_ADMIN_PASSWORD : TEST_HR_PASSWORD, 12);
    await db.collection("admins").insertOne({ ...saved, email, password });
    if (!isSuper) state.admins.push(String(saved._id));
  }

  // Shifts the server already made are used instead of the saved ones
  for (const saved of EJSON.parse(content).shifts || []) {
    const existing = await db.collection("shifts").findOne({ name: saved.name });
    if (existing) content = content.replaceAll(String(saved._id), String(existing._id));
    else await db.collection("shifts").insertOne(saved);
  }

  const data = EJSON.parse(content);
  state.employees = data.employees.map((employee) => String(employee._id));
  state.numbersBefore = data.numbersBefore;
  state.numbersAfter = data.numbers;
  fs.writeFileSync(STATE_FILE, JSON.stringify(state));

  for (const name of ["employees", ...RECORDS]) {
    // Copies saved before a kind of record existed do not have it.
    if (!data[name]?.length) continue;
    await db.collection(name).insertMany(data[name]);
    console.log(`${name}: ${data[name].length}`);
  }
  for (const { code, prefix, paddingLength } of COMPANIES) {
    if (!data.numbers[code]) continue;
    await db.collection("employeecodeconfigs").updateOne(
      { company: code },
      {
        $set: { nextNumber: data.numbers[code] },
        $setOnInsert: { prefix, paddingLength, isActive: true, createdAt: new Date(), updatedAt: new Date() },
      },
      { upsert: true }
    );
  }

  console.log("Documents and joining kits...");
  fs.mkdirSync(UPLOADS, { recursive: true });
  for (const employee of data.employees) {
    for (const document of employee.uploadedDocuments || []) {
      fs.copyFileSync(
        path.join(here, "test-files", path.basename(document.fileName)),
        path.join(UPLOADS, path.basename(document.filePath))
      );
    }
    if (employee.joiningKitPdfPath) await generateJoiningKitPdf(employee);
  }
  console.log(`Done: ${data.employees.length} employees. Test logins use TEST_HR_PASSWORD.`);
};

const action = { add, remove, save: saveSnapshot, load }[process.argv[2]];
if (!action) stop("Use: npm run test-data:add, :remove, :save or :load");
await mongoose.connect(MONGODB_URI);
try {
  await action();
} catch (error) {
  console.error(`Stopped: ${error.message}`);
  if (["add", "load"].includes(process.argv[2])) console.error("Run test-data:remove to clear what was created.");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
