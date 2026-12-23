// Look of the joining kit: brand header and footer, headings, tables and
// signature lines. The content of each page is in joiningKitService.js.
import { GREEN, LOGO, NAVY, ORANGE } from "./pdf.js";

const PAGE = { width: 595.28, height: 841.89, side: 42 };
export const CONTENT_WIDTH = PAGE.width - PAGE.side * 2;
const FOOTER_BAND = 30;

const TINT = "#EEF0FF";
const LINE = "#C3C8DC";
const MUTED = "#4F5966";

export const val = (value) => (value === undefined || value === null ? "" : String(value));
export const yesNo = (value) => (value === true ? "Yes" : value === false ? "No" : "");

// A value inside a sentence: bold, or dots to fill in by hand.
export const BLANK = "........................";
export const fill = (value) => ({ text: val(value) || BLANK, bold: Boolean(val(value)) });

// ---------- brand ----------

// The two leaves printed on every page of the company brochure.
const leaf = (opacity = 1) => `<svg viewBox="0 0 500 566" xmlns="http://www.w3.org/2000/svg">
<path fill="${ORANGE}" fill-opacity="${opacity}" d="M6 380C45 240 75 150 200 108C290 80 370 58 485 10Q497 8 495 22C470 75 455 115 420 142C370 178 270 188 180 212C90 240 50 300 6 380Z"/>
<path fill="${GREEN}" fill-opacity="${opacity}" d="M15 560C5 430 20 290 200 268C270 262 320 258 378 234Q392 230 390 246C370 290 350 325 322 345C280 365 200 345 120 375C50 400 25 450 15 560Z"/></svg>`;

export const kitBackground = () => [
  { svg: leaf(0.05), width: 330, absolutePosition: { x: 250, y: 400 } },
  {
    absolutePosition: { x: 0, y: 0 },
    canvas: [
      { type: "rect", x: 0, y: 0, w: PAGE.width, h: 7, color: NAVY },
      { type: "rect", x: PAGE.width - 130, y: 0, w: 130, h: 7, color: ORANGE },
      { type: "rect", x: 0, y: PAGE.height - FOOTER_BAND, w: PAGE.width, h: FOOTER_BAND, color: NAVY },
      { type: "rect", x: 0, y: PAGE.height - FOOTER_BAND - 3, w: PAGE.width, h: 3, color: ORANGE },
    ],
  },
];

export const kitHeader = (company) => () => ({
  margin: [PAGE.side, 22, PAGE.side, 0],
  stack: [
    {
      columns: [
        { image: LOGO, width: 128 },
        {
          alignment: "right",
          stack: [
            { text: company, font: "Poppins", bold: true, fontSize: 10, color: NAVY },
            { text: "Employee Joining Kit", fontSize: 8, color: MUTED },
          ],
        },
      ],
    },
    {
      margin: [0, 9, 0, 0],
      canvas: [{ type: "line", x1: 0, y1: 0, x2: CONTENT_WIDTH, y2: 0, lineWidth: 0.7, lineColor: LINE }],
    },
  ],
});

// ---------- pages ----------

// One page of the Word document. It always starts on a new sheet; if long
// details need more room, the extra sheet gets the same signature line.
// `sign` is a function: pdfmake cannot print the same object twice.
export const kitPage = ({ content, sign, signHeight = 0, footerText }) => ({
  section: content,
  pageMargins: [PAGE.side, 82, PAGE.side, FOOTER_BAND + 14 + signHeight],
  footer: (page, pages) => [
    {
      // Inside the navy band at the bottom of the sheet.
      relativePosition: { x: 0, y: 14 + signHeight + 10 },
      fontSize: 7.5,
      color: "white",
      columns: [
        { width: PAGE.side, text: "" },
        { width: "*", text: footerText },
        { width: "auto", text: `Page ${page} of ${pages}`, bold: true },
        { width: PAGE.side, text: "" },
      ],
    },
    ...(sign ? [{ margin: [PAGE.side, 6, PAGE.side, 0], ...sign() }] : []),
  ],
});

// Date, place and any extra lines on the left, signature on the right.
export const signatureLine = ({ image, date, place, left = [], label = "Signature of Employee" }) => ({
  columns: [
    {
      width: "*",
      margin: [0, 10, 0, 0],
      stack: [
        ...[["Date", date || BLANK], ["Place", place || BLANK], ...left].map(([name, value]) => ({
          margin: [0, 0, 0, 4],
          text: [{ text: `${name}: `, color: MUTED }, { text: val(value), bold: value !== BLANK }],
        })),
      ],
    },
    {
      width: 170,
      alignment: "center",
      stack: [
        image
          ? { image, fit: [150, 38], alignment: "center" }
          : { text: " ", margin: [0, 24, 0, 0] },
        {
          margin: [0, 3, 0, 3],
          canvas: [{ type: "line", x1: 0, y1: 0, x2: 170, y2: 0, lineWidth: 0.8, lineColor: NAVY }],
        },
        { text: label, bold: true, color: NAVY },
      ],
    },
  ],
});

// ---------- text ----------

export const title = (value, { note, margin = [0, 4, 0, 14] } = {}) => ({
  margin,
  stack: [
    { text: value, font: "Poppins", bold: true, fontSize: 14, color: NAVY, alignment: "center" },
    ...(note ? [{ text: note, fontSize: 9, color: MUTED, alignment: "center" }] : []),
    {
      margin: [CONTENT_WIDTH / 2 - 30, 4, 0, 0],
      canvas: [
        { type: "rect", x: 0, y: 0, w: 46, h: 3, r: 1.5, color: NAVY },
        { type: "rect", x: 49, y: 0, w: 11, h: 3, r: 1.5, color: ORANGE },
      ],
    },
  ],
});

export const heading = (value, margin = [0, 12, 0, 6]) => ({
  margin,
  columnGap: 6,
  columns: [
    { width: 3, canvas: [{ type: "rect", x: 0, y: 1.5, w: 3, h: 12, color: ORANGE }] },
    { width: "*", text: value, font: "Poppins", bold: true, fontSize: 10.5, color: NAVY },
  ],
});

export const paragraph = (value, extra = {}) => ({
  text: value,
  margin: [0, 5, 0, 5],
  lineHeight: 1.4,
  alignment: "justify",
  ...extra,
});

export const list = (items) => ({
  margin: [9, 0, 0, 0],
  markerColor: ORANGE,
  ul: items.map((item) => ({
    margin: [0, 0, 0, 4],
    ...(Array.isArray(item)
      ? {
          stack: [
            item[0],
            {
              type: "circle",
              margin: [0, 3, 0, 0],
              markerColor: NAVY,
              ul: item[1].map((text) => ({ text, margin: [0, 0, 0, 3] })),
            },
          ],
        }
      : { text: item }),
  })),
});

// ---------- forms and tables ----------

// Label and value on a ruled line. A row holds one or two [label, value].
export const fields = (rows, { labelWidth = 108, padding = 5 } = {}) => {
  const line = [false, false, false, true];
  const none = [false, false, false, false];
  return {
    table: {
      widths: [labelWidth, "*", 82, "*"],
      body: rows.map((row) => {
        const cells = row.flatMap(([label, value], index) => [
          { text: label, color: MUTED, border: none, margin: [index ? 8 : 0, 0, 0, 0] },
          value && typeof value === "object"
            ? { ...value, border: none }
            : { text: val(value) || " ", bold: true, border: line },
        ]);
        return cells.length === 2 ? [cells[0], { ...cells[1], colSpan: 3 }, {}, {}] : cells;
      }),
    },
    layout: {
      hLineWidth: () => 0.6,
      vLineWidth: () => 0,
      hLineColor: () => LINE,
      paddingLeft: () => 0,
      paddingTop: () => padding,
      paddingBottom: () => 2,
    },
  };
};

// DD/MM/YYYY written one digit per box, as on the paper form.
export const dateBoxes = (date) => {
  const parts = /^\d{2}\/\d{2}\/\d{4}$/.test(date) ? date.split("/") : ["  ", "  ", "    "];
  return {
    columnGap: 10,
    columns: parts.map((part, index) => ({
      width: "auto",
      stack: [
        {
          table: {
            widths: [...part].map(() => 11),
            body: [[...part].map((digit) => ({ text: digit, bold: true, alignment: "center" }))],
          },
          layout: tableLines,
        },
        { text: ["(Date)", "(Month)", "(Year)"][index], fontSize: 7, color: MUTED, alignment: "center", margin: [0, 1, 0, 0] },
      ],
    })),
  };
};

const tableLines = {
  hLineWidth: () => 0.6,
  vLineWidth: () => 0.6,
  hLineColor: () => LINE,
  vLineColor: () => LINE,
  paddingTop: () => 3,
  paddingBottom: () => 2,
};

// Table with at least `minRows` rows, so blanks can be filled in by hand.
export const grid = (
  headers,
  rows,
  { minRows = 1, widths = headers.map(() => "*"), fontSize = 8.5, padding = 4, center = [] } = {}
) => {
  const body = rows.map((row) => row.map((cell) => (cell && typeof cell === "object" ? cell : { text: val(cell) })));
  while (body.length < minRows) body.push(headers.map(() => ({ text: " " })));
  const align = (cells) =>
    cells.map((cell, index) => (center.includes(index) ? { ...cell, alignment: "center" } : cell));

  return {
    fontSize,
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths,
      body: [
        align(headers.map((text) => ({ text, bold: true, color: "white", fillColor: NAVY }))),
        ...body.map(align),
      ],
    },
    layout: {
      ...tableLines,
      fillColor: (row) => (row > 0 && row % 2 === 0 ? "#F6F7FE" : null),
      paddingTop: () => padding,
      paddingBottom: () => padding - 1,
    },
  };
};

// Heading kept on the same page as its table, unless the table is long.
export const tableSection = (label, headers, rows, options) => ({
  unbreakable: rows.length <= 8,
  stack: [heading(label), grid(headers, rows, options)],
});

// "Yes" in green and "No" in red, for the checklist and declarations.
export const answer = (value) => ({
  text: yesNo(value),
  bold: true,
  color: value ? "#2F7D26" : "#B42318",
});

export const photoFrame = (image) => ({
  table: {
    widths: [92],
    heights: [112],
    body: [
      [
        image
          ? { image, fit: [92, 112], alignment: "center" }
          : { text: "PHOTO", alignment: "center", color: MUTED, margin: [0, 48, 0, 0] },
      ],
    ],
  },
  layout: { hLineWidth: () => 1, vLineWidth: () => 1, hLineColor: () => NAVY, vLineColor: () => NAVY },
});

// Navy panel at the top of the first page, with the employee's summary.
export const coverPanel = (heading, rows) => ({
  margin: [0, 2, 0, 14],
  table: {
    widths: ["*"],
    body: [
      [
        {
          fillColor: NAVY,
          margin: [16, 12, 14, 12],
          stack: [
            // Drawn beside the heading, in the panel's top right corner.
            { svg: leaf(), width: 34, relativePosition: { x: CONTENT_WIDTH - 72, y: -4 } },
            { text: heading, font: "Poppins", bold: true, fontSize: 19, color: "white" },
            {
              margin: [0, 7, 0, 0],
              color: "white",
              layout: "noBorders",
              table: {
                widths: [62, "*", 68, "*"],
                body: rows.map((row) =>
                  row.flatMap(([label, value]) => [
                    { text: label, color: "#C9CDFF" },
                    { text: val(value) || "—", bold: true },
                  ])
                ),
              },
            },
          ],
        },
      ],
    ],
  },
  layout: "noBorders",
});

// Box for a handwritten statement, with the answer given in the HRMS.
export const statementBox = (label, value) => ({
  margin: [0, 0, 0, 12],
  table: {
    widths: ["*", 90],
    heights: ["auto", 44],
    body: [
      [
        { text: label, bold: true, color: NAVY, fillColor: TINT, border: [true, true, false, true] },
        {
          text: ["Confirmed: ", answer(value)],
          alignment: "right",
          fillColor: TINT,
          border: [false, true, true, true],
        },
      ],
      [{ text: " ", colSpan: 2 }, {}],
    ],
  },
  layout: { ...tableLines, paddingTop: () => 4, paddingBottom: () => 3 },
});
