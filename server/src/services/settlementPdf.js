import { companyName } from "../config/companies.js";
import { LOGO, NAVY, ORANGE, renderPdf } from "./pdf.js";

const inr = (value) =>
  `₹ ${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
const date = (day) => (day ? day.split("-").reverse().join("-") : "—");
const monthLabel = (month) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
const right = (text, extra = {}) => ({ text, alignment: "right", ...extra });
const head = (text, extra = {}) => ({ text, bold: true, color: "white", fillColor: NAVY, ...extra });
const detail = (label, value) => [
  { text: label, color: "#646F7D" },
  { text: String(value || "—"), bold: true },
];

const amountTable = (title, rows, totalLabel, total) => ({
  margin: [0, 0, 0, 12],
  table: {
    widths: ["*", 110],
    dontBreakRows: true,
    body: [
      [head(title), head("Amount", { alignment: "right" })],
      ...rows.map(([label, value]) => [label, right(inr(value))]),
      [{ text: totalLabel, bold: true }, right(inr(total), { bold: true })],
    ],
  },
  layout: {
    hLineColor: () => "#D3D7DC",
    vLineColor: () => "#D3D7DC",
    paddingTop: () => 5,
    paddingBottom: () => 5,
  },
});

export const createSettlementPdf = (exit, { salaries, totals, service }) => {
  const net = totals.netAmount;
  const sign = (label) => ({
    stack: [
      { canvas: [{ type: "line", x1: 0, y1: 0, x2: 200, y2: 0, lineWidth: 0.7, lineColor: "#646F7D" }] },
      { text: label, margin: [0, 4, 0, 0], color: "#646F7D" },
    ],
  });

  return renderPdf({
    info: { title: `Final settlement ${exit.employeeId}` },
    pageMargins: [40, 40, 40, 40],
    ...(exit.status === "OPEN" && {
      watermark: { text: "DRAFT", color: "#999999", opacity: 0.15 },
    }),
    content: [
      {
        columns: [
          { image: LOGO, width: 150 },
          {
            stack: [
              { text: "FULL AND FINAL SETTLEMENT", fontSize: 14, bold: true, color: NAVY },
              { text: `Last working day ${date(exit.lastWorkingDay)}`, fontSize: 10 },
            ],
            alignment: "right",
          },
        ],
      },
      { text: companyName(exit.company), bold: true, fontSize: 12, margin: [0, 10, 0, 6] },
      { canvas: [{ type: "line", x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 2, lineColor: ORANGE }] },
      {
        margin: [0, 12, 0, 12],
        layout: "noBorders",
        table: {
          widths: [95, "*", 95, "*"],
          body: [
            [...detail("Employee", exit.employeeName), ...detail("Employee ID", exit.employeeId)],
            [...detail("Designation", exit.designation), ...detail("Client site", exit.clientSite)],
            [...detail("Joining date", date(exit.joinedOn)), ...detail("Service", `${service.years} years ${service.months} months`)],
          ],
        },
      },
      amountTable(
        "Payable",
        [
          ...salaries.map(({ month, netPay }) => [`Net salary, ${monthLabel(month)}`, netPay]),
          ["Leave encashment", exit.leaveEncashment],
          ["Gratuity", exit.gratuity],
          ["Bonus", exit.bonus],
          ["Other payment", exit.otherPayment],
        ],
        "Total payable",
        totals.payable
      ),
      amountTable(
        "Recovery",
        [
          ["Notice period", exit.noticeRecovery],
          ["Advance or loan", exit.advanceRecovery],
          ["Uniform and assets", exit.assetRecovery],
          ["Other recovery", exit.otherRecovery],
        ],
        "Total recovery",
        totals.recovery
      ),
      {
        layout: "noBorders",
        table: {
          widths: ["*", "auto"],
          body: [
            [
              {
                text: net < 0 ? "RECOVERABLE FROM EMPLOYEE" : "NET AMOUNT PAYABLE",
                bold: true, fontSize: 12, color: NAVY, fillColor: "#EEF0FF", margin: [8, 8, 0, 8],
              },
              right(inr(Math.abs(net)), { bold: true, fontSize: 14, color: NAVY, fillColor: "#EEF0FF", margin: [0, 7, 8, 7] }),
            ],
          ],
        },
      },
      ...(exit.remarks ? [{ text: `Remarks: ${exit.remarks}`, margin: [0, 12, 0, 0] }] : []),
      {
        unbreakable: true,
        stack: [
          {
            text: "I have received the amount above in full and final settlement of my dues.",
            margin: [0, 24, 0, 46],
          },
          { columns: [sign("Employee signature and date"), sign("Authorised signatory and date")], columnGap: 60 },
        ],
      },
    ],
  });
};
