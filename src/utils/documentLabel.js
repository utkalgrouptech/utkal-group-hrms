export const EDUCATION_CERTIFICATE = "Education Certificate";

// Name shown for an uploaded document. An education certificate also names the
// education entry it belongs to: "Education Certificate – Matriculation".
export const documentLabel = (document, educationDetails = []) => {
  if (document.documentName !== EDUCATION_CERTIFICATE) return document.documentName;

  const education = educationDetails.find(
    (item) => item.certificateDocumentId && item.certificateDocumentId === document._id
  );
  const detail = [education?.degreeExamPassed, education?.institution].filter(Boolean).join(", ");
  return detail ? `${EDUCATION_CERTIFICATE} – ${detail}` : EDUCATION_CERTIFICATE;
};
