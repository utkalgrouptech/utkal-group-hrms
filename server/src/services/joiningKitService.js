
import fs from "fs";
import path from "path";
import os from "os";
import { fileURLToPath } from "url";
import { promisify } from "util";
import { execFile } from "child_process";

import Docxtemplater from "docxtemplater";
import PizZip from "pizzip";

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEMPLATE_PATH = path.resolve(
  __dirname,
  "../../templates/Utkal-Joining-Kit-Template.docx"
);

const OUTPUT_DIR = path.resolve(
  __dirname,
  "../../uploads/joining-kits"
);

const formatDate = (value) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
};

const prepareData = (employee) => {
  const data = employee.toObject
    ? employee.toObject()
    : employee;
console.log("JOINING KIT DATA CHECK:", {
  presentAddress: data.addresses?.present,
  permanentAddress: data.addresses?.permanent,
  language: data.languagesKnown?.[0],
  spouse: data.familyDetails?.spouse,
  employeeId: data.employeeId,
});

  const personal = data.personalDetails || {};
  const employment = data.employmentDetails || {};
  const nextKin = personal.nextKin || {};

  // Top-level placeholders already present in the template
  return {
    ...data,

    employeeName: personal.name || "",
    aliases: personal.aliases || "",
    fatherMotherSpouseName:
      personal.fatherMotherSpouseName || "",

    dateOfJoining: formatDate(personal.dateOfJoining),
    employeeId: data.employeeId || "",
    bloodGroup: personal.bloodGroup || "",
    dateOfBirthWords: personal.dateOfBirthWords || "",
    birthPlace: personal.birthPlace || "",
    personalState: personal.state || "",
    nationality: personal.nationality || "",
    religion: personal.religion || "",
    category: personal.category || "",
    identificationMarks: personal.identificationMarks || "",

    nextKinName: nextKin.name || "",
    nextKinRelationship: nextKin.relationship || "",
    nextKinAddress: nextKin.address || "",

    hobbiesInterests:
      data.otherDetails?.hobbiesInterests || "",

    awardsAchievements:
      data.otherDetails?.awardsAchievements || "",

    personalEmailAddress:
      data.otherDetails?.personalEmailAddress || "",

    joinedAt: employment.joinedAt || "",
    designation: employment.designation || "",
    clientSite: employment.clientSite || "",
    siteLocation: employment.siteLocation || "",
    offerLetterDate: formatDate(employment.offerLetterDate),
  };
};

export const generateJoiningKitPdf = async (employee) => {
  if (!employee) {
    throw new Error("Employee record is required.");
  }

  if (employee.status !== "APPROVED") {
    throw new Error("Joining kit can only be generated for approved employees.");
  }

  if (!employee.employeeId) {
    throw new Error("Employee ID is missing.");
  }

  const libreOfficePath = process.env.LIBREOFFICE_PATH;

  if (!libreOfficePath) {
    throw new Error("LIBREOFFICE_PATH is missing in server/.env.");
  }

  if (!fs.existsSync(TEMPLATE_PATH)) {
    throw new Error("Joining kit template was not found.");
  }

  await fs.promises.mkdir(OUTPUT_DIR, { recursive: true });

  const safeEmployeeId = employee.employeeId.replace(
    /[^a-zA-Z0-9_-]/g,
    "_"
  );

  const fileName = `Joining-Kit-${safeEmployeeId}.pdf`;
  const pdfPath = path.join(OUTPUT_DIR, fileName);

  const tempDir = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), "utkal-joining-kit-")
  );

  const docxPath = path.join(
    tempDir,
    `Joining-Kit-${safeEmployeeId}.docx`
  );

  try {
    const content = await fs.promises.readFile(TEMPLATE_PATH);
    const zip = new PizZip(content);

    const doc = new Docxtemplater(zip, {
  paragraphLoop: true,
  linebreaks: true,
  nullGetter: () => "",
});

    doc.render(prepareData(employee));

    const generatedDocx = doc.toBuffer();

    await fs.promises.writeFile(docxPath, generatedDocx);

    // Remove an older PDF so LibreOffice can create the new version.
    if (fs.existsSync(pdfPath)) {
      await fs.promises.unlink(pdfPath);
    }

    await execFileAsync(
      libreOfficePath,
      [
        "--headless",
        "--convert-to",
        "pdf",
        "--outdir",
        OUTPUT_DIR,
        docxPath,
      ],
      {
        windowsHide: true,
        timeout: 120000,
      }
    );

    if (!fs.existsSync(pdfPath)) {
      throw new Error("LibreOffice did not create the joining kit PDF.");
    }

    return {
      fileName,
      filePath: `uploads/joining-kits/${fileName}`,
      absolutePath: pdfPath,
      generatedAt: new Date(),
    };
  
  } catch (error) {
    console.error("Joining Kit Generation Error:");

    if (error.properties?.errors) {
      error.properties.errors.forEach((item, index) => {
        console.error(`\nError ${index + 1}:`);
        console.error("Type:", item.properties?.id);
        console.error("Explanation:", item.properties?.explanation);
        console.error("Tag:", item.properties?.xtag);
        console.error("Context:", item.properties?.context);
console.error("Offset:", item.properties?.offset);
        console.error("File:", item.properties?.file);
      });
    } else {
      console.error(error);
    }

    throw new Error(
      error.properties?.errors
        ?.map((item) => item.properties?.explanation || item.message)
        .join(" | ") || error.message
    );
  } finally {
    await fs.promises.rm(tempDir, {
      recursive: true,
      force: true,
    });
  }

};
