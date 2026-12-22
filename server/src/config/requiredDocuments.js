// Documents every employee must provide. Shared by the API and the web app.
export const REQUIRED_EMPLOYEE_DOCUMENTS = [
  {
    name: "Aadhaar Front",
    aliases: ["aadhaarfront", "aadhaarcardfront"],
  },
  {
    name: "Aadhaar Back",
    aliases: ["aadhaarback", "aadhaarcardback"],
  },
  {
    name: "Photograph",
    aliases: [
      "photograph",
      "photographs",
      "passportphoto",
      "passportsizephoto",
      "passportsizephotographs",
    ],
  },
  {
    name: "Bank Details",
    aliases: [
      "bankdetails",
      "bankdetailsproof",
      "bankdetailproof",
      "bankproof",
    ],
  },
  {
    name: "Self Declaration",
    aliases: [
      "selfdeclaration",
      "selfdeclarationform",
      "handwrittenselfdeclaration",
    ],
  },
  {
    name: "Employee Signature",
    aliases: ["employeesignature", "signature", "employeesign"],
  },
];

export const normalizeDocumentName = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

// Names of required documents that have no copy in one of the allowed statuses.
export const getMissingRequiredDocuments = (
  employee,
  allowedStatuses = ["UPLOADED", "VERIFIED"]
) => {
  const uploadedDocuments = employee.uploadedDocuments || [];

  return REQUIRED_EMPLOYEE_DOCUMENTS.filter((required) => {
    return !uploadedDocuments.some((doc) => {
      const documentName = normalizeDocumentName(doc.documentName);

      return (
        required.aliases.includes(documentName) &&
        allowedStatuses.includes(doc.status)
      );
    });
  }).map((required) => required.name);
};
