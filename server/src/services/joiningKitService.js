import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { companyName } from "../config/companies.js";
import { LOGO, NAVY, renderPdf } from "./pdf.js";
import * as text from "./joiningKitText.js";

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUTPUT_DIR = path.join(serverRoot, "uploads/joining-kits");

const BLANK = "........................";
const val = (value) => (value === undefined || value === null ? "" : String(value));
const fill = (value) => ({ text: val(value) || BLANK, bold: Boolean(val(value)) });
const yesNo = (value) => (value === true ? "Yes" : value === false ? "No" : "");

// Accepts Date objects and the YYYY-MM-DD strings typed into the form.
const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
};

// Path of an uploaded JPG/PNG, or null if missing, a PDF or not a real image.
const findImage = (employee, names) => {
  const document = [...(employee.uploadedDocuments || [])]
    .reverse()
    .find((doc) => names.includes(doc.documentName) && doc.status !== "REJECTED");
  if (!document?.filePath) return null;

  const file = path.resolve("uploads/employees", path.basename(document.filePath));
  if (!fs.existsSync(file)) return null;

  const start = fs.readFileSync(file).subarray(0, 4).toString("hex");
  return start === "89504e47" || start.startsWith("ffd8ff") ? file : null;
};

const heading = (value) => ({ text: value, bold: true, fontSize: 11, color: NAVY, margin: [0, 12, 0, 5] });
const title = (value, extra = {}) => ({ text: value, bold: true, fontSize: 14, color: NAVY, alignment: "center", margin: [0, 0, 0, 12], ...extra });
const newPage = (value) => title(value, { pageBreak: "before" });
const paragraph = (value) => ({ text: value, margin: [0, 5, 0, 5], lineHeight: 1.35 });
const list = (items) => ({
  ul: items.map((item) => (Array.isArray(item) ? { stack: [item[0], { ul: item[1] }] } : item)),
  margin: [6, 0, 0, 0],
});

const pairs = (rows) => ({
  layout: "noBorders",
  table: {
    widths: [105, "*", 95, "*"],
    body: rows.map((row) => {
      const cells = row.flatMap(([label, value]) => [
        { text: label, color: "#4F5966" },
        { text: val(value) || "—", bold: true },
      ]);
      return cells.length === 2 ? [cells[0], { ...cells[1], colSpan: 3 }, {}, {}] : cells;
    }),
  },
});

// Table with at least `minRows` rows, so blanks can be filled in by hand.
const grid = (headers, rows, minRows = 1, widths = headers.map(() => "*")) => {
  const body = rows.map((row) => row.map(val));
  while (body.length < minRows) body.push(headers.map(() => " "));
  return {
    fontSize: 8.5,
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths,
      body: [headers.map((label) => ({ text: label, bold: true, fillColor: "#EEF0FF" })), ...body],
    },
    layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => "#828C99", vLineColor: () => "#828C99" },
  };
};

// Heading kept on the same page as its table, unless the table is long.
const tableSection = (label, headers, rows, minRows) => ({
  unbreakable: rows.length <= 8,
  stack: [heading(label), grid(headers, rows, minRows)],
});

const buildKit = (data, images) => {
  const personal = data.personalDetails || {};
  const job = data.employmentDetails || {};
  const present = data.addresses?.present || {};
  const permanent = data.addresses?.permanent || {};
  const family = data.familyDetails || {};
  const spouse = family.spouse || {};
  const other = data.otherDetails || {};
  const declaration = data.employeeDeclaration || {};
  const checklist = data.joiningChecklist || {};
  const policy = data.policyAcceptance || {};

  // The kit always lists the three IDs and the standard assets, filled in or not.
  const savedIds = other.identityDocuments || [];
  const identityDocuments = [
    ...text.IDENTITY_DOCUMENTS.map(
      (type) => savedIds.find((d) => d.documentType === type) || { documentType: type }
    ),
    ...savedIds.filter((d) => !text.IDENTITY_DOCUMENTS.includes(d.documentType)),
  ];
  const savedAssets = (data.assetsIssued || []).filter(Boolean);
  const assets = savedAssets.length
    ? savedAssets
    : text.ASSETS.map((product) => ({ product }));

  // The form stores the joining date in joinedAt; the letter needs a place.
  const joinedAt =
    job.joinedAt && !/^\d{4}-\d{2}-\d{2}/.test(job.joinedAt)
      ? job.joinedAt
      : companyName(job.company);

  const name = val(personal.name);
  const parent = val(personal.fatherMotherSpouseName);
  const joined = formatDate(personal.dateOfJoining);
  const place = val(job.siteLocation);

  const signature = (date = joined, extra = []) => ({
    unbreakable: true,
    margin: [0, 16, 0, 4],
    columns: [
      { stack: [`Date: ${date || BLANK}`, { text: `Place: ${place || BLANK}`, margin: [0, 6, 0, 0] }] },
      {
        alignment: "right",
        stack: [
          images.signature
            ? { image: images.signature, fit: [130, 45], alignment: "right" }
            : { text: " ", margin: [0, 22, 0, 0] },
          { text: "Signature of Employee", bold: true },
          ...extra,
        ],
      },
    ],
  });

  // A function, because pdfmake cannot print the same object twice.
  const letterHead = () => [
    "TO,",
    { text: "Human Resource Department", bold: true },
    "4Th Floor Kalinga Vihar Patrapada, Bhubaneswar, Khordha",
    "751019, Odisha",
  ];

  return [
    // Checklist
    title("JOINING KIT"),
    pairs([
      [["Employee", name], ["Employee ID", data.employeeId]],
      [["Company", companyName(job.company)], ["Client site", job.clientSite]],
    ]),
    { text: " " },
    grid(
      ["SL NO", "Documents", "Status (yes/No)"],
      text.CHECKLIST.map(([label, key], index) => [index + 1, label, yesNo(checklist[key])]),
      1,
      [40, "*", 100]
    ),

    // Master details
    newPage("EMPLOYEE MASTER DETAILS Cum SERVICE RECORD"),
    {
      columns: [
        {
          width: "*",
          stack: [
            { ...heading("Personal Particulars"), margin: [0, 0, 0, 5] },
            pairs([
              [["Name", name]],
              [["Aliases if any", personal.aliases]],
              [["Son/Daughter/Wife of", parent]],
              [["Date of Joining", joined], ["Employee ID No", data.employeeId]],
              [["DOB in Figures", formatDate(personal.dob)], ["Blood Group", personal.bloodGroup]],
              [["Date of Birth (words)", personal.dateOfBirthWords]],
            ]),
          ],
        },
        images.photo
          ? { width: 95, image: images.photo, fit: [90, 110], alignment: "right" }
          : {
              width: 95,
              table: { widths: [80], heights: [100], body: [[{ text: "PHOTO", alignment: "center", margin: [0, 42, 0, 0] }]] },
            },
      ],
    },
    pairs([
      [["Birth Place", personal.birthPlace], ["State", personal.state]],
      [["Nationality", personal.nationality], ["Religion", personal.religion]],
      [["Category", personal.category]],
      [["Identification Marks", personal.identificationMarks]],
      [["Name of next Kin", personal.nextKin?.name], ["Relationship", personal.nextKin?.relationship]],
      [["Address of next Kin", personal.nextKin?.address]],
    ]),
    heading("Address details"),
    grid(
      ["", "Present", "Permanent"],
      [
        ["Address", present.address, permanent.address],
        ["City / District", [present.city, present.district].filter(Boolean).join(" / "), [permanent.city, permanent.district].filter(Boolean).join(" / ")],
        ["State", present.state, permanent.state],
        ["Pin", present.pin, permanent.pin],
        ["Phone No", present.phoneNo, permanent.phoneNo],
      ],
      1,
      [80, "*", "*"]
    ),
    signature(),

    tableSection(
      "Education details",
      ["Name of School/ Institute/University", "Degree/Exam Passed", "From", "To", "Duration of Course", "Major (Subject)", "% of Marks"],
      (data.educationDetails || []).map((e) => [e.institution, e.degreeExamPassed, formatDate(e.from), formatDate(e.to), e.durationOfCourse, e.majorSubject, e.percentageOfMarks]),
      3
    ),
    tableSection(
      "Training/ Membership of Professional Institution",
      ["Name of the Institution", "Nature of Training / Membership", "Duration of Training"],
      (data.trainingMemberships || []).map((t) => [t.institution, t.natureOfTrainingMembership, t.durationOfTraining]),
      2
    ),
    tableSection(
      "Languages Known",
      ["Language", "Speak", "Read", "Write"],
      (data.languagesKnown || []).map((l) => [l.language, yesNo(l.speak), yesNo(l.read), yesNo(l.write)]),
      2
    ),
    tableSection(
      "Previous Employment Particulars, if any",
      ["Name of Employer", "Address", "From", "To", "Last Salary Drawn (CTC)", "Nature of work", "Reason for leaving"],
      (data.previousEmployments || []).map((p) => [p.employerName, p.address, formatDate(p.from), formatDate(p.to), p.lastSalaryDrawnCTC, p.natureOfWork, p.reasonForLeaving]),
      2
    ),
    tableSection(
      "Family Particulars: Spouse’s Details (if married)",
      ["Name", "DOB", "Date of Marriage", "Sex", "Qualification", "Occupation"],
      [[spouse.name, formatDate(spouse.dob), formatDate(spouse.dateOfMarriage), spouse.sex, spouse.qualification, spouse.occupation]]
    ),
    tableSection(
      "Children Details",
      ["Name", "DOB", "Sex", "Qualification", "Occupation", "Address"],
      (family.children || []).map((c) => [c.name, formatDate(c.dob), c.sex, c.qualification, c.occupation, c.address]),
      2
    ),
    tableSection(
      "Parents and Other Dependent Details",
      ["Name", "DOB", "Sex", "Relationship", "Qualification", "Occupation", "Address"],
      (family.parentsAndDependents || []).map((p) => [p.name, formatDate(p.dob), p.sex, p.relationship, p.qualification, p.occupation, p.address]),
      2
    ),
    tableSection(
      "Other Details",
      ["ID", "ID No.", "Date of Issue", "Valid upto", "Place of Issue", "Country of Issue"],
      identityDocuments.map((d) => [d.documentType, d.idNumber, formatDate(d.dateOfIssue), formatDate(d.validUpto), d.placeOfIssue, d.countryOfIssue]),
      3
    ),
    { text: " " },
    pairs([
      [["Hobbies & Interests", other.hobbiesInterests]],
      [["Awards & Achievements", other.awardsAchievements]],
      [["Personal Mail Address", other.personalEmailAddress]],
    ]),
    {
      unbreakable: true,
      stack: [
        paragraph(text.DECLARATION),
        paragraph([
          "I testify that my date of birth as recorded in the Medical Card and the Service Card on the basis of Matriculation Certificate / School Leaving certificate / Medical Examination held on ",
          BLANK,
          " is ",
          fill(formatDate(personal.dob)),
          " (in figure) ",
          fill(personal.dateOfBirthWords),
          " (in words) and the same is correct. I am bound by this and that the same will not be disputed in future by me.",
        ]),
        { text: "Authorized Signatory with Designation (Verifying Officer): ........................................", margin: [0, 14, 0, 0] },
        signature(),
      ],
    },

    // Terms
    { stack: letterHead(), pageBreak: "before" },
    { text: "Subject: Acceptance of Terms & Conditions", bold: true, margin: [0, 10, 0, 6] },
    "Dear Madam/Sir,",
    paragraph([
      "I have joined at ", fill(joinedAt), " on dated ", fill(joined), " as the Designation ", fill(job.designation),
      " I am posted at the client site ", fill(job.clientSite), " Located at ", fill(job.siteLocation), ".",
    ]),
    paragraph([
      "The offer letter dated ", fill(formatDate(job.offerLetterDate)),
      " has the total composition structure and I agree to join with this said composition structure.",
    ]),
    title("TERMS & CONDITIONS FOR JOINING", { margin: [0, 8, 0, 2] }),
    ...text.TERMS.flatMap((section) =>
      section === "SIGN" ? [signature()] : [{ ...heading(section[0]), headlineLevel: 1 }, list(section[1])]
    ),

    // Policies
    newPage("LEAVE POLICY"),
    list(text.LEAVE_POLICY),
    title("DUTY & OVERTIME (OT) POLICY", { margin: [0, 18, 0, 10] }),
    list(text.OVERTIME_POLICY),
    signature(),

    newPage("PENALTIES & PUNISHMENT POLICY – UTKAL GROUP"),
    grid(
      ["Sl. No.", "Offence / Violation", "Penalty / Disciplinary Action"],
      text.PENALTIES.map((row, index) => [index + 1, ...row]),
      1,
      [35, "*", 190]
    ),
    paragraph({ text: text.TERMINATION, bold: true }),
    heading("Acceptance"),
    paragraph([
      "I ", fill(name), " S/O/D/O ", fill(parent),
      " have carefully read and understood the terms and conditions stated in the appointment letter and hereby confirm my acceptance for the same as designation of ",
      fill(job.designation), ". I undertake to abide by the same.",
    ]),
    signature(formatDate(policy.penaltiesDate) || joined, [`Employee Name: ${name}`, `Employee ID: ${val(data.employeeId)}`]),

    // Assets
    { stack: letterHead(), pageBreak: "before" },
    {
      text: "Subject: Employee Declaration for return of office assets issued to him/her for clearance purpose before leaving the job",
      bold: true,
      margin: [0, 10, 0, 6],
    },
    "Dear Madam/Sir,",
    paragraph([
      "I have joined at ", fill(joinedAt), ", on dated ", fill(joined), " as the Designation ", fill(job.designation),
      ". I am posted at the client site ", fill(job.clientSite), " Located at ", fill(job.siteLocation),
      ". I have received the following office assets at joining time at ", fill(companyName(job.company)), " listed below:",
    ]),
    grid(
      ["SL", "Product", "Size", "Pair", "Status", "Confirmation"],
      assets.map((a, index) => [index + 1, a.product, a.size, a.pair, a.status, a.confirmation]),
      4,
      [25, "*", 50, 50, 80, 90]
    ),
    paragraph([
      "I have received the material / assets from HR Department mentioned above on dated ",
      fill(formatDate(data.assetDeclaration?.receivedDate)), ". ", text.ASSET_DECLARATION,
    ]),
    "Thanks and Regards",
    signature(formatDate(data.assetDeclaration?.receivedDate) || joined, [
      `Employee Name: ${name}`,
      `Employee Code: ${val(data.employeeId)}`,
      `Client Site: ${val(job.clientSite)}`,
    ]),

    // Declaration
    newPage("DECLARATION"),
    paragraph([
      "I, ", fill(name), " Son/Daughter of Shri ", fill(declaration.parentName || parent), " age ", fill(declaration.age),
      " years, resident of ", fill(declaration.residentialAddress || present.address), " do hereby declare that",
    ]),
    grid(
      ["Declaration", "Confirmed"],
      [
        ["No Bribe", yesNo(declaration.noBribe)],
        ["No Criminal Case", yesNo(declaration.noCriminalCase)],
        ["No alcohol or Drugs", yesNo(declaration.noAlcoholOrDrugs)],
      ],
      1,
      ["*", 100]
    ),
    paragraph(text.FALSE_INFORMATION),
    { text: "The Punishments are:-", bold: true, margin: [0, 4, 0, 4] },
    list(text.PUNISHMENTS),
    signature(formatDate(declaration.declarationDate) || joined),

    // Exit form: filled in by hand when the employee leaves
    newPage("EXIT FORM"),
    ...[
      `Name: ${name}`,
      "Present Address:",
      `Father’s / Spouse Name: ${parent}`,
      "Mob No:",
      "Reason for Exit:",
      "Notice Date:",
      "Exit Date:",
      "Approved By:",
      "Employee Signature:-",
    ].map((line) => ({ text: line, margin: [0, 10, 0, 10] })),
  ];
};

export const createJoiningKitBuffer = async (employee) => {
  if (!employee) throw new Error("Employee record is required.");
  if (employee.status !== "APPROVED") {
    throw new Error("Joining kit can only be generated for approved employees.");
  }
  if (!employee.employeeId) throw new Error("Employee ID is missing.");

  const data = employee.toObject ? employee.toObject() : employee;
  const render = (images) =>
    renderPdf({
      info: { title: `Joining Kit ${data.employeeId}` },
      header: { image: LOGO, width: 120, margin: [40, 22, 0, 0] },
      footer: (page, pages) => ({
        columns: [`Employee ID: ${data.employeeId}`, { text: `Page ${page} of ${pages}`, alignment: "right" }],
        margin: [40, 15, 40, 0],
        fontSize: 8,
        color: "#646F7D",
      }),
      // Keep a section heading with the text that follows it.
      pageBreakBefore: (node, { getFollowingNodesOnPage }) =>
        node.headlineLevel === 1 && getFollowingNodesOnPage().length === 0,
      content: buildKit(data, images),
    });

  try {
    return await render({
      photo: findImage(data, ["Photograph"]),
      signature: findImage(data, ["Employee Signature"]),
    });
  } catch (error) {
    // A damaged photo or signature must not block the whole kit.
    console.error("Joining kit images skipped:", error.message);
    return render({});
  }
};

export const generateJoiningKitPdf = async (employee) => {
  const pdf = await createJoiningKitBuffer(employee);
  const fileName = `Joining-Kit-${employee.employeeId.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
  const absolutePath = path.join(OUTPUT_DIR, fileName);

  await fs.promises.mkdir(OUTPUT_DIR, { recursive: true });
  await fs.promises.writeFile(absolutePath, pdf);

  return {
    fileName,
    filePath: `uploads/joining-kits/${fileName}`,
    absolutePath,
    generatedAt: new Date(),
  };
};
