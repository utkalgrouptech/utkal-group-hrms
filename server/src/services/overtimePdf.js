import { companyName } from "../config/companies.js";
import { LOGO, NAVY, renderPdf } from "./pdf.js";

const GRID = {
  hLineColor: () => "#D3D7DC",
  vLineColor: () => "#D3D7DC",
  paddingTop: () => 4,
  paddingBottom: () => 4,
};
const inr = (value) => `₹ ${Number(value || 0).toLocaleString("en-IN")}`;
const right = (text, extra = {}) => ({ text: String(text), alignment: "right", ...extra });

/**
 * The overtime sheet of a month: each day of each person with a total, and a
 * place to sign. One page or more for each site.
 * @param pay  also prints the hourly rate and the amounts
 */
export const createOvertimePdf = ({ month, records, pay }) => {
  const title = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const group = (list, key) => {
    const map = new Map();
    list.forEach((item) => map.set(key(item), [...(map.get(key(item)) || []), item]));
    return [...map.values()];
  };
  const total = (list, key) => list.reduce((sum, item) => sum + (item[key] || 0), 0);
  const head = (text, alignment = "left") => ({ text, alignment, bold: true, color: "white", fillColor: NAVY });
  const columns = [
    head("Employee"), head("Date"), head("Duty"), head("In"), head("Out"), head("Normal h", "right"), head("Overtime h", "right"),
    ...(pay ? [head("Rate an hour", "right"), head("Amount", "right")] : [head("Status")]),
    head("Reason"), head("Employee signature"),
  ];

  const page = (list, index) => {
    const people = group([...list].sort((a, b) => a.employeeName.localeCompare(b.employeeName) || a.date.localeCompare(b.date)), (item) => String(item.employee));
    return {
      ...(index && { pageBreak: "before" }),
      stack: [
        {
          columns: [
            { image: LOGO, width: 120 },
            {
              alignment: "right",
              stack: [{ text: "OVERTIME SHEET", fontSize: 14, bold: true, color: NAVY }, { text: title }],
            },
          ],
        },
        { text: `${companyName(list[0].company)}, ${list[0].clientSite}`, bold: true, fontSize: 11, margin: [0, 8, 0, 8] },
        {
          fontSize: 8.5,
          layout: GRID,
          table: {
            headerRows: 1,
            dontBreakRows: true,
            widths: pay ? [115, 50, 48, 30, 30, 42, 48, 55, 58, "*", 90] : [125, 55, 60, 35, 35, 45, 52, 55, "*", 110],
            body: [
              columns,
              ...people.flatMap((mine) => [
                ...mine.map((item, row) => [
                  row ? "" : { stack: [{ text: item.employeeName, bold: true }, { text: [item.employeeId, item.designation].filter(Boolean).join(", "), fontSize: 7.5, color: "#58617D" }] },
                  item.date.split("-").reverse().join("-"),
                  item.dayOff ? "Day off" : item.dutyName || "Normal day",
                  item.checkIn || "–",
                  item.checkOut || "–",
                  right(item.normalHours),
                  right(item.hours),
                  ...(pay ? [right(inr(item.rate)), right(inr(item.amount))] : [item.status === "APPROVED" ? "Approved" : "Waiting"]),
                  item.reason || "",
                  "",
                ]),
                [
                  { text: `Total, ${mine[0].employeeName}`, colSpan: 6, bold: true, fillColor: "#EEF0FF" }, "", "", "", "", "",
                  right(total(mine, "hours"), { bold: true, fillColor: "#EEF0FF" }),
                  ...(pay ? [{ text: "", fillColor: "#EEF0FF" }, right(inr(total(mine, "amount")), { bold: true, fillColor: "#EEF0FF" })] : [{ text: "", fillColor: "#EEF0FF" }]),
                  { text: "", fillColor: "#EEF0FF" },
                  { text: "", fillColor: "#EEF0FF", margin: [0, 8, 0, 8] },
                ],
              ]),
            ],
          },
        },
        {
          margin: [0, 10, 0, 0],
          bold: true,
          text: `Site total: ${people.length} ${people.length === 1 ? "person" : "people"}, ${total(list, "hours")} hours${pay ? `, ${inr(total(list, "amount"))}` : ""}`,
        },
        {
          unbreakable: true,
          margin: [0, 40, 0, 0],
          color: "#58617D",
          columns: [{ text: "Prepared by (Site HR)" }, { text: "Checked by (site in-charge)", alignment: "center" }, { text: "Approved by (HQ)", alignment: "right" }],
        },
      ],
    };
  };

  return renderPdf({
    info: { title: `Overtime sheet ${month}` },
    pageOrientation: "landscape",
    pageMargins: [30, 30, 30, 30],
    footer: (current, count) => ({ text: `${current} of ${count}`, alignment: "center", fontSize: 7.5, color: "#828C99" }),
    content: group([...records].sort((a, b) => a.company.localeCompare(b.company) || a.clientSite.localeCompare(b.clientSite)), (item) => `${item.company}|${item.clientSite}`).map(page),
  });
};
