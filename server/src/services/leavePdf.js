import { companyName } from "../config/companies.js";
import { LOGO, NAVY, ORANGE, renderPdf } from "./pdf.js";

const TYPES = { EARNED: "Earned leave", SICK: "Sick leave", CASUAL: "Casual leave", UNPAID: "Leave Without Pay" };
const STATUS = { PENDING: "Waiting for approval", APPROVED: "Approved", REJECTED: "Rejected", CANCELLED: "Cancelled" };
const day = (value) =>
  new Date(typeof value === "string" ? `${value}T00:00:00Z` : value).toLocaleDateString("en-IN", {
    day: "numeric", month: "long", year: "numeric", timeZone: typeof value === "string" ? "UTC" : "Asia/Kolkata",
  });

// The leave application with HQ's decision, to print and sign.
export const createLeavePdf = (leave) => {
  const rows = [
    ["Name", leave.employeeName],
    ["Employee ID", leave.employeeId],
    ["Designation", leave.designation],
    ["Company and site", `${companyName(leave.company)}, ${leave.clientSite}`],
    ["Applied on", day(leave.createdAt)],
    ["Type of leave", TYPES[leave.type]],
    ["From", day(leave.startDate)],
    ["To", day(leave.endDate)],
    ["Days", leave.halfDay ? "Half a day" : String(leave.days)],
    ["Reason", leave.reason],
    ["Phone while away", leave.contactPhone],
    ["Work covered by", leave.coveredBy],
    ["Entered by", leave.askedByEmployee ? "The employee, in the HRMS" : leave.requestedBy?.name],
  ];
  const decision = [
    ["Decision", STATUS[leave.status]],
    ...(leave.reviewedBy ? [["Decided by", `${leave.reviewedBy.name}, ${day(leave.reviewedAt)}`]] : []),
    ...(leave.reviewRemarks ? [["Remarks", leave.reviewRemarks]] : []),
    ...(leave.cancelReason ? [["Cancelled because", leave.cancelReason]] : []),
  ];
  const table = (list) => ({
    table: {
      widths: [130, "*"],
      body: list.map(([label, value]) => [{ text: label, color: "#58617D" }, { text: value || "–", bold: true }]),
    },
    layout: { hLineColor: () => "#D3D7DC", vLineColor: () => "#D3D7DC", paddingTop: () => 6, paddingBottom: () => 6 },
  });

  return renderPdf({
    info: { title: `Leave application ${leave.employeeId}` },
    pageMargins: [40, 40, 40, 40],
    content: [
      { columns: [{ image: LOGO, width: 150 }, { text: "LEAVE APPLICATION", fontSize: 16, bold: true, color: NAVY, alignment: "right" }] },
      { margin: [0, 12, 0, 14], canvas: [{ type: "line", x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 2, lineColor: ORANGE }] },
      table(rows),
      { text: "Decision of HQ", bold: true, fontSize: 11, color: NAVY, margin: [0, 18, 0, 6] },
      table(decision),
      {
        margin: [0, 70, 0, 0],
        color: "#58617D",
        columns: [{ text: "Employee signature" }, { text: "Site HR signature", alignment: "center" }, { text: "HQ signature", alignment: "right" }],
      },
    ],
  });
};
