import { companyName } from "../config/companies.js";
import { LOGO, NAVY, ORANGE, renderPdf } from "./pdf.js";

const inr = (value) =>
  `₹ ${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;

const monthLabel = (month) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

const detail = (label, value) => [
  { text: label, color: "#646F7D" },
  { text: String(value || "—"), bold: true },
];
const right = (text, extra = {}) => ({ text, alignment: "right", ...extra });

export const createPayslipPdf = (slip) => {
  const earnings = [
    ["Basic", slip.basic],
    ["HRA", slip.hra],
    ["Other allowances", slip.otherAllowances],
    ...(slip.overtimePay ? [[`Overtime (${slip.overtimeHours} h)`, slip.overtimePay]] : []),
    ["Bonus", slip.bonus],
  ];
  const deductions = [
    ["Provident Fund (PF)", slip.pf],
    ["ESI", slip.esi],
    // Not everyone pays it
    ...(slip.professionalTax ? [["Professional Tax", slip.professionalTax]] : []),
    ...(slip.deductionItems || []).map((item) => [item.label, item.amount]),
    ["Other deductions", slip.otherDeductions],
  ];
  const lines = Array.from({ length: Math.max(earnings.length, deductions.length) }, (_, index) => [
    earnings[index],
    deductions[index],
  ]);
  const cells = (line) => (line ? [line[0], right(inr(line[1]))] : ["", ""]);
  const head = (text, alignment = "left") => ({
    text,
    alignment,
    bold: true,
    color: "white",
    fillColor: NAVY,
  });

  return renderPdf({
    info: { title: `Payslip ${slip.employeeId} ${slip.month}` },
    pageMargins: [40, 40, 40, 40],
    ...(slip.status === "DRAFT" && {
      watermark: { text: "DRAFT", color: "#999999", opacity: 0.15 },
    }),
    content: [
      {
        columns: [
          { image: LOGO, width: 150 },
          {
            stack: [
              { text: "PAYSLIP", fontSize: 16, bold: true, color: NAVY },
              { text: monthLabel(slip.month), fontSize: 11 },
            ],
            alignment: "right",
          },
        ],
      },
      { text: companyName(slip.company), bold: true, fontSize: 12, margin: [0, 10, 0, 6] },
      {
        canvas: [{ type: "line", x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 2, lineColor: ORANGE }],
      },
      {
        margin: [0, 12, 0, 12],
        layout: "noBorders",
        table: {
          widths: [85, "*", 85, "*"],
          body: [
            [...detail("Employee", slip.employeeName), ...detail("Employee ID", slip.employeeId)],
            [...detail("Designation", slip.designation), ...detail("Client site", slip.clientSite)],
            [...detail("Days in month", slip.daysInMonth), ...detail("Paid days", slip.paidDays)],
            [
              ...detail("Present", `${slip.presentDays} + ${slip.halfDays} half`),
              ...detail("Weekly offs", String(slip.weeklyOffs)),
            ],
            [
              ...detail("Paid leave", String(slip.paidLeaveDays)),
              ...detail(
                "Unpaid days",
                String(slip.absentDays + slip.unpaidLeaveDays + slip.unmarkedDays)
              ),
            ],
          ],
        },
      },
      {
        table: {
          widths: ["*", 90, "*", 90],
          body: [
            [head("Earnings"), head("Amount", "right"), head("Deductions"), head("Amount", "right")],
            ...lines.map(([earning, deduction]) => [...cells(earning), ...cells(deduction)]),
            [
              { text: "Gross earnings", bold: true },
              right(inr(slip.grossEarnings), { bold: true }),
              { text: "Total deductions", bold: true },
              right(inr(slip.totalDeductions), { bold: true }),
            ],
          ],
        },
        layout: { hLineColor: () => "#D3D7DC", vLineColor: () => "#D3D7DC", paddingTop: () => 5, paddingBottom: () => 5 },
      },
      {
        margin: [0, 14, 0, 0],
        layout: "noBorders",
        table: {
          widths: ["*", "auto"],
          body: [
            [
              { text: "NET PAY", bold: true, fontSize: 12, color: NAVY, fillColor: "#EEF0FF", margin: [8, 8, 0, 8] },
              right(inr(slip.netPay), { bold: true, fontSize: 14, color: NAVY, fillColor: "#EEF0FF", margin: [0, 7, 8, 7] }),
            ],
          ],
        },
      },
      ...(slip.remarks ? [{ text: `Remarks: ${slip.remarks}`, margin: [0, 12, 0, 0] }] : []),
      {
        text: "This is a computer-generated payslip and does not need a signature.",
        color: "#828C99",
        fontSize: 8,
        margin: [0, 24, 0, 0],
      },
    ],
  });
};
