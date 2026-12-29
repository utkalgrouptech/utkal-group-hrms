import { companyName } from "../config/companies.js";
import { workMode } from "../config/workOptions.js";
import { LOGO, NAVY, renderPdf } from "./pdf.js";

const day = (date, options) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", ...options });
const GRID = {
  hLineColor: () => "#D3D7DC",
  vLineColor: () => "#D3D7DC",
  paddingTop: () => 4,
  paddingBottom: () => 4,
};

const cell = (person, date, isHoliday) => {
  if (person.leave[date] === "FULL") return { text: "Leave", color: "#3D43D6", bold: true, alignment: "center" };
  const duty = person.duties[date];
  if (!duty) return { text: isHoliday ? "Holiday" : "–", color: "#8A93AD", alignment: "center" };
  if (duty.off) return { text: "Weekly off", color: "#58617D", fillColor: "#F1F3F8", alignment: "center" };
  return {
    alignment: "center",
    stack: [
      { text: duty.shiftName, bold: true },
      { text: `${duty.startTime} to ${duty.endTime}`, fontSize: 7.5 },
      { text: workMode(duty.workMode), fontSize: 7.5, bold: ["REMOTE", "HYBRID"].includes(duty.workMode), color: "#58617D" },
      ...(duty.post ? [{ text: duty.post, fontSize: 7.5, color: "#58617D" }] : []),
      ...(person.leave[date] ? [{ text: "Half-day leave", fontSize: 7.5, color: "#3D43D6" }] : []),
    ],
  };
};

// One week for the notice board, one table for each site.
export const createRosterPdf = ({ start, end, dates, people, holidays }) => {
  const sites = new Map();
  people.forEach((person) => {
    const key = `${person.company}|${person.clientSite}`;
    if (!sites.has(key)) sites.set(key, []);
    sites.get(key).push(person);
  });
  const holiday = (date, company) =>
    holidays.find((item) => item.date === date && (!item.companies.length || item.companies.includes(company)));
  const long = { day: "numeric", month: "long", year: "numeric" };

  return renderPdf({
    info: { title: `Duty schedule ${start}` },
    pageOrientation: "landscape",
    pageMargins: [30, 30, 30, 30],
    content: [...sites.values()].map((group, index) => {
      const [{ company, clientSite }] = group;
      return {
        ...(index && { pageBreak: "before" }),
        stack: [
          {
            columns: [
              { image: LOGO, width: 120 },
              {
                alignment: "right",
                stack: [
                  { text: "DUTY SCHEDULE", fontSize: 14, bold: true, color: NAVY },
                  { text: `${day(start, long)} to ${day(end, long)}` },
                ],
              },
            ],
          },
          { text: `${companyName(company)}, ${clientSite}`, bold: true, fontSize: 11, margin: [0, 8, 0, 8] },
          {
            table: {
              headerRows: 1,
              dontBreakRows: true,
              widths: [130, ...dates.map(() => "*")],
              body: [
                [
                  { text: "Employee", bold: true, color: "white", fillColor: NAVY },
                  ...dates.map((date) => ({
                    text: `${day(date, { weekday: "short" })} ${day(date, { day: "numeric", month: "short" })}${holiday(date, company) ? `\n${holiday(date, company).name}` : ""}`,
                    bold: true,
                    color: "white",
                    fillColor: NAVY,
                    alignment: "center",
                  })),
                ],
                ...group.map((person) => [
                  { stack: [{ text: person.employeeName, bold: true }, { text: [person.employeeId, person.designation].filter(Boolean).join(", "), fontSize: 7.5, color: "#58617D" }] },
                  ...dates.map((date) => cell(person, date, Boolean(holiday(date, company)))),
                ]),
              ],
            },
            layout: GRID,
          },
        ],
      };
    }),
  });
};
