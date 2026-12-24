// A small Excel file writer. CSV is not safe for bank account numbers: Excel
// drops leading zeros and rounds long numbers. Here text stays text.
import { saveBlob } from "./download";

const encoder = new TextEncoder();

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let value = n;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
const crc32 = (bytes) => {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};

// A zip file without compression, which is all an .xlsx needs.
const zip = (files) => {
  const parts = [];
  const directory = [];
  let offset = 0;

  for (const [name, content] of files) {
    const nameBytes = encoder.encode(name);
    const data = encoder.encode(content);
    // The same header stands before the file and, a little longer, in the
    // directory at the end.
    const header = (signature, inDirectory) => {
      const view = new DataView(new ArrayBuffer(inDirectory ? 46 : 30));
      let at = 0;
      const u16 = (value) => (view.setUint16(at, value, true), (at += 2));
      const u32 = (value) => (view.setUint32(at, value, true), (at += 4));
      u32(signature);
      if (inDirectory) u16(20);
      u16(20); // version needed
      u16(0x0800); // names are UTF-8
      u16(0); // not compressed
      u16(0); // time
      u16(0x21); // date: 1 January 1980
      u32(crc32(data));
      u32(data.length);
      u32(data.length);
      u16(nameBytes.length);
      u16(0);
      if (inDirectory) {
        u16(0);
        u16(0);
        u16(0);
        u32(0);
        u32(offset);
      }
      return new Uint8Array(view.buffer);
    };

    directory.push(header(0x02014b50, true), nameBytes);
    parts.push(header(0x04034b50, false), nameBytes, data);
    offset += 30 + nameBytes.length + data.length;
  }

  const size = directory.reduce((sum, part) => sum + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return [...parts, ...directory, new Uint8Array(end.buffer)];
};

const escapeXml = (value) =>
  String(value)
    // Characters that XML does not allow would make the file unreadable.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const columnName = (index) =>
  index < 26
    ? String.fromCharCode(65 + index)
    : columnName(Math.floor(index / 26) - 1) + String.fromCharCode(65 + (index % 26));

// Numbers become numbers, everything else text. Style 1 is the bold heading row.
const cell = (value, column, row) => {
  const at = `${columnName(column)}${row + 1}`;
  if (typeof value === "number" && Number.isFinite(value)) return `<c r="${at}"><v>${value}</v></c>`;
  return `<c r="${at}" t="inlineStr"${row === 0 ? ' s="1"' : ""}><is><t xml:space="preserve">${escapeXml(value ?? "")}</t></is></c>`;
};

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml";

export const xlsxParts = (rows, sheetName = "Sheet1") => {
  const widths = rows[0].map((_, column) =>
    Math.min(40, Math.max(...rows.map((row) => String(row[column] ?? "").length)) + 3)
  );
  return zip([
    [
      "[Content_Types].xml",
      `${XML}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${TYPE}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/></Types>`,
    ],
    [
      "_rels/.rels",
      `${XML}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `${XML}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    ],
    [
      "xl/styles.xml",
      `${XML}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" xfId="0"/><xf fontId="1" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ],
    [
      "xl/worksheets/sheet1.xml",
      `${XML}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths
        .map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`)
        .join("")}</cols><sheetData>${rows
        .map((row, index) => `<row r="${index + 1}">${row.map((value, column) => cell(value, column, index)).join("")}</row>`)
        .join("")}</sheetData></worksheet>`,
    ],
  ]);
};

export const saveXlsx = (rows, fileName, sheetName) =>
  saveBlob(new Blob(xlsxParts(rows, sheetName), { type: `${TYPE}.sheet` }), fileName);
