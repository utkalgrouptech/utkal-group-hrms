import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { companyName } from "../config/companies.js";
import { dateInWords } from "../utils/dateInWords.js";
import { joiningKitTitle } from "../utils/joiningKitName.js";
import { jobAtJoining } from "./employeeHistory.js";
import { NAVY, renderPdf } from "./pdf.js";
import * as text from "./joiningKitText.js";
import {
  BLANK, answer, coverPanel, dateBoxes, fields, fill, grid, heading, kitBackground, kitHeader, kitPage, list,
  paragraph, photoFrame, signatureLine, statementBox, tableSection, title, val, yesNo,
} from "./joiningKitLayout.js";

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUTPUT_DIR = path.join(serverRoot, "uploads/joining-kits");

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

const buildKit = (data, images) => {
  const personal = data.personalDetails || {};
  const job = jobAtJoining(data);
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
  // The papers were signed when the person first joined, so they keep that date.
  const first = data.earlierService?.[0]?.joined;
  const joined = formatDate(first || personal.dateOfJoining);
  const place = val(job.siteLocation);
  const dobWords = dateInWords(personal.dob) || personal.dateOfBirthWords;

  const signature = ({ date = joined, ...more } = {}) => () =>
    signatureLine({ image: images.signature, date, place, ...more });

  // A function, because pdfmake cannot print the same object twice.
  const letterHead = () => [
    "TO,",
    { text: "Human Resource Department", bold: true },
    "4Th Floor Kalinga Vihar Patrapada, Bhubaneswar, Khordha",
    "751019, Odisha",
  ];

  // Each entry is one page of the Word document, in the same order.
  const pages = [
    // 1. Checklist
    {
      content: [
        coverPanel("EMPLOYEE JOINING KIT", [
          [["Employee", name], ["Employee ID", data.employeeId]],
          [["Company", companyName(job.company)], ["Client site", job.clientSite]],
          [["Designation", job.designation], ["Joining date", joined]],
        ]),
        heading("Documents Checklist", [0, 0, 0, 6]),
        grid(
          ["SL NO", "Documents", "Status (yes/No)"],
          text.CHECKLIST.map(([label, key], index) => [index + 1, label, answer(checklist[key])]),
          { widths: [40, "*", 100], fontSize: 9.5, padding: 3.9, center: [0, 2] }
        ),
      ],
    },

    // 2. Personal particulars
    {
      sign: signature(),
      signHeight: 72,
      content: [
        title("EMPLOYEE MASTER DETAILS Cum SERVICE RECORD", { note: "(Fill in Block Letter)" }),
        heading("Personal Particulars", [0, 6, 0, 4]),
        {
          columnGap: 20,
          columns: [
            {
              width: "*",
              ...fields(
                [
                  [["Name (in block letters)", name.toUpperCase()]],
                  [["Aliases if any", personal.aliases]],
                  [["Son/Daughter/Wife of", parent]],
                  [["Date of Joining", joined]],
                  [["Employee ID No", data.employeeId]],
                ],
                { padding: 13 }
              ),
            },
            { width: "auto", margin: [0, 8, 0, 0], ...photoFrame(images.photo) },
          ],
        },
        fields(
          [
            [["Blood Group", personal.bloodGroup]],
            [["Date of Birth (words)", dobWords]],
            [["DOB in Figures", dateBoxes(formatDate(personal.dob))]],
            [["Birth Place", personal.birthPlace], ["State", personal.state]],
            [["Nationality", personal.nationality], ["Religion", personal.religion]],
            [["SC/ST/OBC/Any Other", personal.category]],
            [["Identification Marks", personal.identificationMarks]],
            [["Name of next Kin", personal.nextKin?.name], ["Relationship", personal.nextKin?.relationship]],
            [["Address of next Kin", personal.nextKin?.address]],
          ],
          { padding: 13 }
        ),
      ],
    },

    // 3. Address, education, training and languages
    {
      sign: signature(),
      signHeight: 72,
      content: [
        heading("Address details", [0, 0, 0, 6]),
        grid(
          ["", "Present", "Permanent"],
          [
            ["Address", present.address, permanent.address],
            ["City / District", [present.city, present.district].filter(Boolean).join(" / "), [permanent.city, permanent.district].filter(Boolean).join(" / ")],
            ["State", present.state, permanent.state],
            ["Pin", present.pin, permanent.pin],
            ["Phone No", present.phoneNo, permanent.phoneNo],
          ],
          { widths: [80, "*", "*"] }
        ),
        tableSection(
          "Education details",
          ["Name of School/ Institute/University", "Degree/Exam Passed", "From", "To", "Duration of Course", "Major (Subject)", "% of Marks"],
          (data.educationDetails || []).map((e) => [e.institution, e.degreeExamPassed, formatDate(e.from), formatDate(e.to), e.durationOfCourse, e.majorSubject, e.percentageOfMarks]),
          { minRows: 5, widths: ["*", 75, 52, 52, 52, 62, 42] }
        ),
        tableSection(
          "Training/ Membership of Professional Institution",
          ["Name of the Institution", "Nature of Training / Membership", "Duration of Training"],
          (data.trainingMemberships || []).map((t) => [t.institution, t.natureOfTrainingMembership, t.durationOfTraining]),
          { minRows: 3 }
        ),
        tableSection(
          "Languages Known",
          ["Language", "Speak", "Read", "Write"],
          (data.languagesKnown || []).map((l) => [l.language, yesNo(l.speak), yesNo(l.read), yesNo(l.write)]),
          { minRows: 3, center: [1, 2, 3] }
        ),
      ],
    },

    // 4. Previous employment and family
    {
      sign: signature(),
      signHeight: 72,
      content: [
        heading("Previous Employment Particulars, if any", [0, 0, 0, 6]),
        grid(
          ["Name of Employer", "Address", "From", "To", "Last Salary Drawn (CTC)", "Nature of work", "Reason for leaving"],
          (data.previousEmployments || []).map((p) => [p.employerName, p.address, formatDate(p.from), formatDate(p.to), p.lastSalaryDrawnCTC, p.natureOfWork, p.reasonForLeaving]),
          { minRows: 5, widths: ["*", "*", 52, 52, 62, 62, 65] }
        ),
        tableSection(
          "Family Particulars: Spouse’s Details (if married)",
          ["Name", "DOB", "Date of Marriage", "Sex", "Qualification", "Occupation"],
          [[spouse.name, formatDate(spouse.dob), formatDate(spouse.dateOfMarriage), spouse.sex, spouse.qualification, spouse.occupation]],
          { widths: ["*", 52, 60, 42, "*", "*"] }
        ),
        tableSection(
          "Children Details",
          ["Name", "DOB", "Sex", "Qualification", "Occupation", "Address"],
          (family.children || []).map((c) => [c.name, formatDate(c.dob), c.sex, c.qualification, c.occupation, c.address]),
          { minRows: 4, widths: ["*", 52, 42, 72, 72, "*"] }
        ),
        tableSection(
          "Parents and Other Dependent Details",
          ["Name", "DOB", "Sex", "Relationship", "Qualification", "Occupation", "Address"],
          (family.parentsAndDependents || []).map((p) => [p.name, formatDate(p.dob), p.sex, p.relationship, p.qualification, p.occupation, p.address]),
          { minRows: 6, widths: ["*", 52, 42, 60, 65, 62, "*"] }
        ),
      ],
    },

    // 5. Other details and declaration
    {
      sign: signature({ left: [["Authorized Signatory with Designation (Verifying Officer)", BLANK]] }),
      signHeight: 78,
      content: [
        heading("Other Details", [0, 0, 0, 6]),
        grid(
          ["ID", "ID No.", "Date of Issue", "Valid upto", "Place of Issue", "Country of Issue"],
          identityDocuments.map((d) => [d.documentType, d.idNumber, formatDate(d.dateOfIssue), formatDate(d.validUpto), d.placeOfIssue, d.countryOfIssue]),
          { padding: 6 }
        ),
        { text: " ", fontSize: 4 },
        fields(
          [
            [["Hobbies & Interests", other.hobbiesInterests]],
            [["Awards & Achievements", other.awardsAchievements]],
            [["Personal Mail Address", other.personalEmailAddress]],
          ],
          { padding: 11 }
        ),
        heading("Declaration", [0, 24, 0, 6]),
        paragraph(text.DECLARATION),
        paragraph([
          text.DOB_DECLARATION[0],
          fill(formatDate(other.dateOfBirthProofDate)),
          text.DOB_DECLARATION[1],
          fill(formatDate(personal.dob)),
          text.DOB_DECLARATION[2],
          fill(dobWords),
          text.DOB_DECLARATION[3],
        ]),
      ],
    },

    // 6-8. Terms and conditions
    ...text.TERMS.map((sections, index) => ({
      sign: signature(),
      signHeight: 72,
      content: [
        ...(index === 0
          ? [
              ...letterHead(),
              { text: "Subject: Acceptance of Terms & Conditions", bold: true, color: NAVY, margin: [0, 10, 0, 6] },
              "Dear Madam/Sir,",
              paragraph([
                "I have joined at ", fill(joinedAt), " on dated ", fill(joined), " as the Designation ", fill(job.designation),
                ". I am posted at the client site ", fill(job.clientSite), " Located at ", fill(job.siteLocation), ".",
              ]),
              paragraph([
                "The offer letter dated ", fill(formatDate(job.offerLetterDate)),
                " has the total composition structure and I agree to join with this said composition structure.",
              ]),
              title("TERMS & CONDITIONS FOR JOINING", { margin: [0, 10, 0, 4] }),
            ]
          : []),
        ...sections.map(([label, items], position) => ({
          unbreakable: true,
          stack: [heading(label, [0, index && !position ? 0 : 12, 0, 6]), list(items)],
        })),
      ],
    })),

    // 9. Leave and overtime
    {
      sign: signature(),
      signHeight: 72,
      content: [
        title("LEAVE POLICY"),
        list(text.LEAVE_POLICY),
        title("DUTY & OVERTIME (OT) POLICY", { margin: [0, 26, 0, 14] }),
        list(text.OVERTIME_POLICY),
      ],
    },

    // 10. Penalties
    {
      sign: signature({
        date: formatDate(policy.penaltiesDate) || joined,
        left: [["Employee Name", name], ["Employee ID", data.employeeId]],
      }),
      signHeight: 94,
      content: [
        title("PENALTIES & PUNISHMENT POLICY – UTKAL GROUP", { margin: [0, 0, 0, 8] }),
        grid(
          ["Sl. No.", "Offence / Violation", "Penalty / Disciplinary Action"],
          text.PENALTIES.map((row, index) => [index + 1, ...row]),
          { widths: [32, "*", 190], fontSize: 8, padding: 2.8, center: [0] }
        ),
        paragraph(text.TERMINATION, { bold: true, fontSize: 8.5, lineHeight: 1.2, margin: [0, 8, 0, 0] }),
        heading("Acceptance", [0, 7, 0, 2]),
        paragraph(
          [
            "I ", fill(name), " S/O/D/O ", fill(parent),
            " have carefully read and understood the terms and conditions stated in the appointment letter and hereby confirm my acceptance for the same as designation of ",
            fill(job.designation), ". I undertake to abide by the same.",
          ],
          { fontSize: 9, lineHeight: 1.25, margin: [0, 2, 0, 0] }
        ),
      ],
    },

    // 11. Office assets
    {
      sign: signature({
        date: formatDate(data.assetDeclaration?.receivedDate) || joined,
        left: [["Employee Name", name], ["Employee Code", data.employeeId], ["Client Site", job.clientSite]],
      }),
      signHeight: 112,
      content: [
        ...letterHead(),
        {
          text: "Subject: Employee Declaration for return of office assets issued to him/her for clearance purpose before leaving the job",
          bold: true,
          color: NAVY,
          margin: [0, 12, 0, 8],
        },
        "Dear Madam/Sir,",
        paragraph([
          "I have joined at ", fill(joinedAt), ", on dated ", fill(joined), " as the Designation ", fill(job.designation),
          ". I am posted at the client site ", fill(job.clientSite), " Located at ", fill(job.siteLocation),
          ". I have received the following office assets at joining time at ", fill(companyName(job.company)), " listed below:",
        ]),
        { text: " ", fontSize: 3 },
        grid(
          ["SL", "Product", "Size", "Pair", "Status", "Confirmation"],
          assets.map((a, index) => [index + 1, a.product, a.size, a.pair, a.status, a.confirmation]),
          { minRows: 8, widths: [28, "*", 50, 50, 80, 90], fontSize: 9, padding: 5, center: [0, 2, 3, 4, 5] }
        ),
        { text: " ", fontSize: 3 },
        paragraph([
          "I have received the material / assets from HR Department mentioned above on dated ",
          fill(formatDate(data.assetDeclaration?.receivedDate)), ". ", text.ASSET_DECLARATION,
        ]),
        { text: "Thanks and Regards", margin: [0, 8, 0, 0] },
      ],
    },

    // 12. Declaration
    {
      sign: signature({ date: formatDate(declaration.declarationDate) || joined }),
      signHeight: 72,
      content: [
        fields([[["NAME", name]]], { labelWidth: 50 }),
        title("DECLARATION", { margin: [0, 16, 0, 10] }),
        paragraph([
          "I, ", fill(name), " Son/Daughter of Shri ", fill(declaration.parentName || parent), " age ", fill(declaration.age),
          " years, resident of ", fill(declaration.residentialAddress || present.address), " do hereby declare that",
        ]),
        { text: " ", fontSize: 4 },
        statementBox("No Bribe", declaration.noBribe),
        statementBox("No Criminal Case", declaration.noCriminalCase),
        statementBox("No alcohol or Drugs", declaration.noAlcoholOrDrugs),
        paragraph(text.FALSE_INFORMATION),
        { text: "The Punishments are:-", bold: true, color: NAVY, margin: [0, 6, 0, 5] },
        list(text.PUNISHMENTS),
      ],
    },

    // 13. Exit form: filled in by hand when the employee leaves
    {
      content: [
        title("EXIT FORM"),
        fields(
          [
            [["Name", name]],
            [["Present Address", ""]],
            [["", ""]],
            [["Father’s / Spouse Name", parent]],
            [["Mob No", ""]],
            [["Reason for Exit", ""]],
            [["", ""]],
            [["", ""]],
            [["", ""]],
            [["Notice Date", ""]],
            [["Exit Date", ""]],
            [["Approved By", ""]],
            [["Employee Signature", ""]],
          ],
          { labelWidth: 125, padding: 20 }
        ),
      ],
    },
  ];

  const footerText = `${name}  |  Employee ID: ${data.employeeId}`;
  return pages.map((page) => kitPage({ ...page, footerText }));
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
      info: { title: joiningKitTitle(data), author: "Utkal Group" },
      defaultStyle: { font: "Roboto", fontSize: 9.5, lineHeight: 1.15, color: "#1F2937" },
      header: kitHeader(companyName(jobAtJoining(data).company)),
      background: kitBackground,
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
