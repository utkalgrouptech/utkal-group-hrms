import { useMemo, useState } from "react";
import PageHeader from "../components/ui/PageHeader";
import { useAuth, ROLES } from "../context/AuthContext";
import useApi from "../hooks/useApi";
import AttendanceTrendChart from "../components/charts/AttendanceTrendChart";
import CompanySelect from "../components/ui/CompanySelect";
import Notice from "../components/ui/Notice";
import StatCard from "../components/ui/StatCard";
import { companyName } from "../data/companies";
import { saveCsv } from "../utils/download";
import { currentMonth } from "../utils/format";

const COLUMNS = [
  ["PRESENT", "Present"],
  ["HALF_DAY", "Half day"],
  ["ABSENT", "Absent"],
  ["LEAVE", "Leave"],
  ["WEEKLY_OFF", "Weekly off"],
];

// Share of working days attended. Half days count as half; weekly offs are
// not working days. Returns null when there were no working days.
const attendanceRate = (row) => {
  const working = row.PRESENT + row.HALF_DAY + row.ABSENT + row.LEAVE;
  return working ? Math.round(((row.PRESENT + row.HALF_DAY / 2) / working) * 100) : null;
};
const percent = (rate) => (rate === null ? "—" : `${rate}%`);

export default function Reports() {
  const { user } = useAuth();
  const isHQ = user.role !== ROLES.HR;
  const [month, setMonth] = useState(currentMonth());
  const [company, setCompany] = useState("");
  const [search, setSearch] = useState("");

  const { data, error, loading } = useApi(
    month ? `/attendance/reports/monthly?month=${month}${company ? `&company=${company}` : ""}` : null
  );

  const rows = data?.report || [];
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter(({ _id: e }) =>
      [e.employeeName, e.employeeId, e.clientSite, companyName(e.company)].some((text) =>
        String(text || "").toLowerCase().includes(term)
      )
    );
  }, [rows, search]);

  const totals = rows.reduce(
    (sum, row) => {
      COLUMNS.forEach(([key]) => (sum[key] += row[key]));
      return sum;
    },
    { PRESENT: 0, HALF_DAY: 0, ABSENT: 0, LEAVE: 0, WEEKLY_OFF: 0 }
  );

  const trend = (data?.daily || [])
    .map((day) => ({ date: day.date.slice(8), rate: attendanceRate(day) }))
    .filter((day) => day.rate !== null);

  const exportCsv = () =>
    saveCsv(
      [
        ["Employee ID", "Name", "Company", "Client site", ...COLUMNS.map(([, label]) => label), "Days marked", "Attendance %"],
        ...visible.map((row) => [
          row._id.employeeId,
          row._id.employeeName,
          companyName(row._id.company),
          row._id.clientSite,
          ...COLUMNS.map(([key]) => row[key]),
          row.totalDays,
          attendanceRate(row) ?? "",
        ]),
      ],
      `Attendance-${month}.csv`
    );

  return (
    <div className="space-y-6">
      <PageHeader title="Attendance Reports" subtitle="Monthly attendance for approved employees.">
        <button className="btn-outline" disabled={!visible.length} onClick={exportCsv}>Download CSV</button>
      </PageHeader>

      <div className="card flex flex-wrap items-center gap-3 p-4">
        <input type="month" aria-label="Month" className="input max-w-[180px]" max={currentMonth()} value={month} onChange={(e) => setMonth(e.target.value)} />
        {isHQ && <CompanySelect value={company} onChange={setCompany} />}
        <input type="search" aria-label="Search" className="input max-w-[240px]" placeholder="Search name, ID or site" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Notice>{error}</Notice>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Attendance rate" icon="chart" accent="green" value={percent(attendanceRate(totals))} description="Of working days marked" />
        <StatCard label="Employees" value={rows.length} icon="users" description="In this report" />
        <StatCard label="Absent days" icon="x" value={totals.ABSENT} accent="red" description="This month" />
        <StatCard label="Leave days" value={totals.LEAVE} icon="calendar" accent="orange" description="This month" />
      </div>

      <div className="card p-5">
        <h3 className="card-title mb-1">Daily attendance rate</h3>
        <p className="mb-4 text-xs text-ink-500 dark:text-ink-400">By day of the month, for days that have been marked</p>
        <AttendanceTrendChart data={trend} />
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="table-head">
              <th className="p-4 font-medium">Employee</th>
              {COLUMNS.map(([key, label]) => <th key={key} className="p-4 text-right font-medium">{label}</th>)}
              <th className="p-4 text-right font-medium">Days marked</th>
              <th className="p-4 text-right font-medium">Attendance</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row._id.employee} className="table-row">
                <td className="p-4">
                  <p className="font-medium text-ink-800 dark:text-ink-100">{row._id.employeeName}</p>
                  <p className="text-xs text-ink-400">
                    {row._id.employeeId} · {companyName(row._id.company)} · {row._id.clientSite}
                  </p>
                </td>
                {COLUMNS.map(([key]) => <td key={key} className="p-4 text-right tabular-nums">{row[key]}</td>)}
                <td className="p-4 text-right tabular-nums">{row.totalDays}</td>
                <td className="p-4 text-right font-semibold tabular-nums text-ink-900 dark:text-white">{percent(attendanceRate(row))}</td>
              </tr>
            ))}
            {visible.length === 0 && !error && (
              <tr>
                <td colSpan={8} className="p-8 text-center text-ink-400">
                  {loading ? "Loading..." : "No approved employees match."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
