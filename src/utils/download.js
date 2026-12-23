import api from "../api/axios";

export const saveBlob = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const fetchFile = async (path) => {
  try {
    const response = await api.get(path, { responseType: "blob" });
    return response.data;
  } catch (error) {
    // With responseType "blob" the JSON error message arrives as a blob too.
    const text = await error.response?.data?.text?.().catch(() => "");
    let message = "";
    try {
      message = JSON.parse(text).message;
    } catch {
      // not JSON
    }
    throw new Error(message || "The file could not be downloaded.");
  }
};

export const downloadFile = async (path, fileName) =>
  saveBlob(await fetchFile(path), fileName);

const csvCell = (value) => {
  let text = String(value ?? "");
  // Stop spreadsheet programs treating typed text as a formula.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

export const saveCsv = (rows, fileName) =>
  saveBlob(
    // The BOM makes Excel read names in Indian languages correctly.
    new Blob(["\uFEFF", rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
    fileName
  );
