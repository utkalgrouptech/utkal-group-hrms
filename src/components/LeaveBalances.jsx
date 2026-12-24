import { useState } from "react";
import useApi from "../hooks/useApi";
import { companyName } from "../data/companies";
import { saveCsv } from "../utils/download";
import { currentMonth } from "../utils/format";
import Icon from "./ui/Icon";
import Notice from "./ui/Notice";

const COLUMNS = [
  ["earned", "Earned"],
  ["taken", "Taken"],
  ["waiting", "Waiting"],
  ["available", "Available"],
];

export default function LeaveBalances() {
  const [month, setMonth] = useState(currentMonth());
  const [search, setSearch] = useState("");
  const { data, error, loading } = useApi(month ? `/leaves/balances?month=${month}` : null);

  const term = search.trim().toLowerCase();
  const rows = (data?.balances || []).filter((row) =>
    [row.employeeName, row.employeeId, row.clientSite, companyName(row.company)].some((text) =>
      text.toLowerCase().includes(term)
    )
  );

  const download = () =>
    saveCsv(
      [
        ["Employee ID", "Name", "Company", "Site", ...COLUMNS.map(([, label]) => label)],
        ...rows.map((row) => [
          row.employeeId, row.employeeName, companyName(row.company), row.clientSite,
          ...COLUMNS.map(([key]) => row[key]),
        ]),
      ],
      `Leave balance ${month}.csv`
    );

  return (
    <>
      <div className="card flex flex-wrap items-end gap-4 p-5">
        <div>
          <label className="label" htmlFor="balance-month">Balance for</label>
          <input id="balance-month" type="month" className="input" value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
        <div className="min-w-[200px] flex-1">
          <label className="label" htmlFor="balance-search">Search</label>
          <input id="balance-search" className="input" placeholder="Name, employee ID, company or site" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <button className="btn-outline" disabled={!rows.length} onClick={download}>
          <Icon name="download" size={16} /> Download
        </button>
      </div>
      {data && (
        <p className="text-sm text-ink-600 dark:text-ink-300">
          Each employee earns {data.leavePerMonth} paid day{data.leavePerMonth === 1 ? "" : "s"} a
          month, shared by earned, sick and casual leave.{" "}
          {data.carryForward
            ? "Unused days carry forward until December."
            : "Unused days end with the month."}
        </p>
      )}
      <Notice>{error}</Notice>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="table-head">
              <th className="p-4 font-medium">Employee</th>
              {COLUMNS.map(([key, label]) => (
                <th key={key} className="p-4 text-right font-medium">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.employee} className="table-row">
                <td className="p-4">
                  <p className="font-medium text-ink-800 dark:text-ink-100">{row.employeeName}</p>
                  <p className="text-xs text-ink-400">
                    {row.employeeId} · {companyName(row.company)} · {row.clientSite}
                  </p>
                </td>
                {COLUMNS.map(([key]) => (
                  <td key={key} className={`p-4 text-right tabular-nums ${key === "available" ? "font-semibold text-ink-900 dark:text-white" : ""} ${row[key] < 0 ? "!text-red-600 dark:!text-red-400" : ""}`}>
                    {row[key] < 0 ? `Over by ${-row[key]}` : row[key]}
                  </td>
                ))}
              </tr>
            ))}
            {rows.length === 0 && !error && (
              <tr>
                <td colSpan={5} className="p-8 text-center text-ink-400">
                  {loading ? "Loading..." : "No employees found."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
