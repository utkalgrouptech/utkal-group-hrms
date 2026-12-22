// Single list of Utkal Group companies, used by the API and the web app
// (src/data/companies.js re-exports it). `code` is stored in the database:
// add companies freely, but never rename a code that is already in use.
//
// prefix / nextNumber / paddingLength are only the starting employee-code
// format. Admins can change them later in Settings.
export const COMPANIES = [
  { code: "UTKAL", name: "Utkal Group (Head Office)", prefix: "UG-", nextNumber: 2675, paddingLength: 0 },
  { code: "UCL", name: "Utkal Corporation Ltd.", prefix: "", nextNumber: 110168408, paddingLength: 0 },
  { code: "USL", name: "Utkal Steel Ltd.", prefix: "USL-", nextNumber: 1, paddingLength: 4 },
  { code: "UGL", name: "Utkal Global Ltd.", prefix: "UGL-", nextNumber: 1, paddingLength: 4 },
  { code: "UIPL", name: "Utkal International Pvt. Ltd.", prefix: "UIPL-", nextNumber: 1, paddingLength: 4 },
  { code: "UHPL", name: "Utkal Homes Pvt. Ltd.", prefix: "UHPL-", nextNumber: 1, paddingLength: 4 },
  { code: "UEPL", name: "Utkal Education Pvt. Ltd.", prefix: "UEPL-", nextNumber: 1, paddingLength: 4 },
  { code: "UOPL", name: "Utkal One Pvt. Ltd.", prefix: "UOPL-", nextNumber: 1, paddingLength: 4 },
  { code: "UPSPL", name: "Utkal Power Sourcing Pvt. Ltd.", prefix: "UPSPL-", nextNumber: 1, paddingLength: 4 },
  { code: "USPL", name: "Utkal Smart Pvt. Ltd.", prefix: "USPL-", nextNumber: 1, paddingLength: 4 },
  { code: "UFSPL", name: "Utkal Facility Services Pvt. Ltd.", prefix: "UFSPL-", nextNumber: 1, paddingLength: 4 },
  { code: "TOPFRONT", name: "Topfront Pvt. Ltd.", prefix: "TPF", nextNumber: 440, paddingLength: 6 },
  { code: "MRCS", name: "MR Corporate Services Pvt. Ltd.", prefix: "MRCS-", nextNumber: 1, paddingLength: 4 },
  { code: "ZPLUS", name: "Z Plus Security Management Pvt. Ltd.", prefix: "ZPS-", nextNumber: 1, paddingLength: 4 },
  { code: "ODO", name: "Odo Managements Pvt. Ltd.", prefix: "ODO-", nextNumber: 1, paddingLength: 4 },
  { code: "HOMEDEAL", name: "Homedeal Realty Pvt. Ltd.", prefix: "HDR-", nextNumber: 1, paddingLength: 4 },
  { code: "MYJOB", name: "MyJob Services Pvt. Ltd.", prefix: "MJS-", nextNumber: 1, paddingLength: 4 },
  { code: "MAXIM", name: "Maxim Plus Pvt. Ltd.", prefix: "MXP-", nextNumber: 1, paddingLength: 4 },
  { code: "INDOPLUS", name: "Indoplus Pvt. Ltd.", prefix: "IDP-", nextNumber: 1, paddingLength: 4 },
  { code: "UFOUND", name: "Utkal Foundation", prefix: "UF-", nextNumber: 1, paddingLength: 4 },
  { code: "AYUSHMAN", name: "Ayushman Foundation", prefix: "AYF-", nextNumber: 1, paddingLength: 4 },
];

export const COMPANY_CODES = COMPANIES.map((company) => company.code);

export const companyName = (code) =>
  COMPANIES.find((company) => company.code === code)?.name || code || "—";
