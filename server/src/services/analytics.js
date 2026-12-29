// Sums shared by the dashboard, the reports and the charts on each page.
import Attendance from "../models/Attendance.js";
import Employee from "../models/Employee.js";
import { addDays, daysInMonth, joiningDate, todayIST } from "../utils/dates.js";
import { toEmployeeFilter } from "../utils/scope.js";

export const STATUSES = ["PRESENT", "ABSENT", "HALF_DAY", "LEAVE", "WEEKLY_OFF"];
const LETTERS = { PRESENT: "P", ABSENT: "A", HALF_DAY: "H", LEAVE: "L", WEEKLY_OFF: "WO" };
// "H-PL" and "H-LP" once the type of a half day is chosen
const letterOf = ({ status, halfDayType }) =>
  status === "HALF_DAY" && halfDayType ? `H-${halfDayType}` : LETTERS[status];

export const statusCounts = Object.fromEntries(
  STATUSES.map((status) => [status, { $sum: { $cond: [{ $eq: ["$status", status] }, 1, 0] } }])
);
export const noCounts = () => Object.fromEntries(STATUSES.map((status) => [status, 0]));

// Share of working days attended. Half days count as half; weekly offs are not
// working days. Null when there were no working days.
export const attendanceRate = (row) => {
  const working = row.PRESENT + row.HALF_DAY + row.ABSENT + row.LEAVE;
  return working ? Math.round(((row.PRESENT + row.HALF_DAY / 2) / working) * 100) : null;
};

// The `size` months up to the one given (YYYY-MM or a date), oldest first.
export const recentMonths = (until, size) => {
  const [year, month] = until.split("-").map(Number);
  return Array.from({ length: size }, (_, index) =>
    new Date(Date.UTC(year, month - size + index, 1)).toISOString().slice(0, 7)
  );
};

export const monthEnd = (month) => `${month}-${daysInMonth(month)}`;

export const indiaDay = (date) =>
  new Date(date).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

// The last day worked, or "" for someone who is still here.
export const leavingDate = (employee) =>
  employee.isActive || !employee.deactivatedAt ? "" : indiaDay(employee.deactivatedAt);

// Every time the person worked here. Someone who left and joined again has an
// earlier service with its own dates.
export const servicePeriods = (employee) => [
  ...(employee.earlierService || []),
  { joined: joiningDate(employee), left: leavingDate(employee) },
];

// Attendance totals for each month: [{ month, rate, PRESENT, ... }]
export const attendanceByMonth = async (scope, months) => {
  const rows = await Attendance.aggregate([
    { $match: { ...scope, attendanceDate: { $gte: `${months[0]}-01`, $lte: monthEnd(months.at(-1)) } } },
    { $group: { _id: { $substrBytes: ["$attendanceDate", 0, 7] }, ...statusCounts } },
  ]);
  return months.map((month) => {
    const { _id, ...counts } = rows.find((row) => row._id === month) || noCounts();
    return { month, rate: attendanceRate(counts), ...counts };
  });
};

// Attendance totals for each day that has any: [{ date, rate, PRESENT, ... }]
export const attendanceByDay = async (scope, start, end) => {
  const rows = await Attendance.aggregate([
    { $match: { ...scope, attendanceDate: { $gte: start, $lte: end } } },
    { $group: { _id: "$attendanceDate", ...statusCounts } },
    { $sort: { _id: 1 } },
  ]);
  return rows.map(({ _id, ...counts }) => ({ date: _id, rate: attendanceRate(counts), ...counts }));
};

const siteKey = (company, site) => `${company}|${String(site || "").trim()}`;
const sumCounts = (rows) =>
  rows.reduce(
    (sum, row) => Object.fromEntries(STATUSES.map((status) => [status, sum[status] + row[status]])),
    noCounts()
  );
const summary = (rows) => {
  const counts = sumCounts(rows);
  return { rate: attendanceRate(counts), absent: counts.ABSENT, halfDay: counts.HALF_DAY, leave: counts.LEAVE };
};

// A person who should be marked on the day: has joined and has not left yet.
export const employedOn = (employee, date) =>
  servicePeriods(employee).some(({ joined, left }) => joined <= date && (!left || date <= left));

/**
 * Attendance of every site over the last `size` days, the weakest site first,
 * with the same number of days before that to compare with.
 * @param people  approved employees in the scope, also those who have left
 */
export const attendanceBySite = async (scope, people, today, size = 14) => {
  const days = Array.from({ length: size }, (_, index) => addDays(today, index + 1 - size));
  const [rows, marked] = await Promise.all([
    Attendance.aggregate([
      { $match: { ...scope, attendanceDate: { $gte: addDays(days[0], -size), $lte: today } } },
      {
        $group: {
          _id: { company: "$company", site: "$clientSite", date: "$attendanceDate" },
          ...statusCounts,
        },
      },
    ]),
    // At any site, so that someone who moved is not counted as missing
    Attendance.aggregate([
      {
        $match: {
          employee: { $in: people.map((person) => person._id) },
          attendanceDate: { $gte: days[0], $lte: today },
        },
      },
      { $group: { _id: "$employee", dates: { $push: "$attendanceDate" } } },
    ]),
  ]);

  const sites = new Map();
  const siteOf = (company, name) => {
    const key = siteKey(company, name);
    if (!sites.has(key)) sites.set(key, { company, name: String(name || "").trim(), people: 0, rows: [], unmarked: {} });
    return sites.get(key);
  };
  rows.forEach(({ _id, ...counts }) =>
    siteOf(_id.company, _id.site).rows.push({ date: _id.date, ...counts })
  );
  const markedOn = new Map(marked.map(({ _id, dates }) => [String(_id), new Set(dates)]));
  for (const person of people) {
    const site = siteOf(person.employmentDetails?.company, person.employmentDetails?.clientSite);
    if (person.isActive && joiningDate(person) <= today) site.people += 1;
    for (const date of days) {
      if (employedOn(person, date) && !markedOn.get(String(person._id))?.has(date)) {
        site.unmarked[date] = (site.unmarked[date] || 0) + 1;
      }
    }
  }

  const inPeriod = (row) => row.date >= days[0];
  const list = [...sites.values()]
    .map(({ company, name, people: size, rows: all, unmarked }) => {
      const now = all.filter(inPeriod);
      return {
        company,
        name,
        people: size,
        ...summary(now),
        before: summary(all.filter((row) => !inPeriod(row))).rate,
        // Today can still be marked
        unmarked: days.reduce((sum, date) => sum + (date < today ? unmarked[date] || 0 : 0), 0),
        days: Object.fromEntries(
          days.map((date) => {
            const row = now.find((item) => item.date === date) || noCounts();
            return [
              date,
              {
                rate: attendanceRate(row),
                came: row.PRESENT + row.HALF_DAY / 2,
                working: row.PRESENT + row.HALF_DAY + row.ABSENT + row.LEAVE,
                off: row.WEEKLY_OFF,
                unmarked: unmarked[date] || 0,
              },
            ];
          })
        ),
      };
    })
    .filter((site) => site.people || site.rate !== null)
    .sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101) || a.name.localeCompare(b.name));

  const everything = [...sites.values()].flatMap((site) => site.rows);
  return {
    days,
    sites: list,
    total: {
      ...summary(everything.filter(inPeriod)),
      before: summary(everything.filter((row) => !inPeriod(row))).rate,
      unmarked: list.reduce((sum, site) => sum + site.unmarked, 0),
    },
  };
};

/**
 * One row per person with a letter for every day of the month: P, A, H, L, W,
 * "?" for a day that should have been marked and was not, and "" for a day
 * that does not count (before joining, after leaving, in the future, or at
 * another site).
 */
export const monthRegister = async (scope, month) => {
  const start = `${month}-01`;
  const last = monthEnd(month);
  const today = todayIST();
  const end = last < today ? last : today;

  const records = await Attendance.find({ ...scope, attendanceDate: { $gte: start, $lte: last } })
    .select("employee attendanceDate status halfDayType")
    .lean();
  const workedHere = new Set(records.map((record) => String(record.employee)));

  const people = await Employee.find({
    status: "APPROVED",
    $or: [
      { _id: { $in: [...workedHere] } },
      {
        ...toEmployeeFilter(scope),
        $or: [{ isActive: true }, { deactivatedAt: { $gte: new Date(`${start}T00:00:00+05:30`) } }],
      },
    ],
  })
    .select("employeeId personalDetails.name personalDetails.dateOfJoining employmentDetails isActive deactivatedAt earlierService")
    .lean();

  // Someone who moved is marked at the other site on some days.
  const elsewhere = scope.company
    ? await Attendance.find({
        employee: { $in: people.map((person) => person._id) },
        attendanceDate: { $gte: start, $lte: last },
      })
        .select("employee attendanceDate")
        .lean()
    : [];
  const key = (record) => `${record.employee}|${record.attendanceDate}`;
  const letters = new Map(elsewhere.map((record) => [key(record), ""]));
  records.forEach((record) => letters.set(key(record), letterOf(record)));

  const size = daysInMonth(month);
  return people
    .map((person) => {
      const job = person.employmentDetails || {};
      const belongsHere =
        (!scope.company || job.company === scope.company) &&
        (!scope.clientSite || job.clientSite === scope.clientSite);
      const days = Array.from({ length: size }, (_, index) => {
        const date = addDays(start, index);
        const saved = letters.get(`${person._id}|${date}`);
        if (saved !== undefined) return saved;
        const expected = belongsHere && date <= end && employedOn(person, date);
        return expected ? "?" : "";
      });
      const count = (letter) => days.filter((day) => day.split("-")[0] === letter).length;
      const totals = Object.fromEntries(STATUSES.map((status) => [status, count(LETTERS[status])]));

      return {
        employee: person._id,
        employeeId: person.employeeId,
        employeeName: person.personalDetails?.name || "Unknown",
        company: job.company,
        clientSite: job.clientSite,
        days,
        ...totals,
        marked: STATUSES.reduce((sum, status) => sum + totals[status], 0),
        unmarked: count("?"),
        rate: attendanceRate(totals),
      };
    })
    .sort((a, b) => a.employeeName.localeCompare(b.employeeName));
};
