import { useState } from "react";
import useApi from "../hooks/useApi";
import { companyName } from "../data/companies";
import { saveCsv } from "../utils/download";
import { currentMonth, plural } from "../utils/format";
import FormField from "./ui/FormField";
import Icon from "./ui/Icon";
import Notice from "./ui/Notice";
import Pager from "./ui/Pager";
import Panel from "./ui/Panel";
import Person from "./ui/Person";
import Pill from "./ui/Pill";

const PAGE_SIZE = 20;
const COLUMNS = [
  ["earned", "Earned"],
  ["taken", "Taken"],
  ["waiting", "Waiting"],
  ["available", "Available"],
];

export default function LeaveBalances() {
  const [month, setMonth] = useState(currentMonth());
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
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
      <Notice>{error}</Notice>
      <Panel
        flush
        title="Paid leave balances"
        subtitle={
          data &&
          `Each person earns ${plural(data.leavePerMonth, "paid day")} a month, shared by earned, sick and casual leave. ${
            data.carryForward ? "Unused days carry forward until December." : "Unused days end with the month."
          }`
        }
        action={
          <div className="flex w-full flex-wrap items-end gap-2.5 sm:w-auto">
            <FormField label="Balance for" type="month" value={month} onChange={(e) => { setMonth(e.target.value); setPage(1); }} />
            <FormField label="Search" type="search" className="min-w-0 flex-1 sm:w-56" placeholder="Name, ID or site" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            <button type="button" className="btn-outline" disabled={!rows.length} onClick={download}>
              <Icon name="download" size={16} /> Download
            </button>
          </div>
        }
      >
        <div className="relative overflow-x-auto">
          <table className="table-cards w-full min-w-[640px] text-sm">
            <thead>
              <tr className="table-head">
                <th className="px-5 py-3">Employee</th>
                {COLUMNS.map(([key, label]) => <th key={key} className="px-5 py-3 text-right">{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((row) => (
                <tr key={row.employee} className="table-row tabular-nums">
                  <td className="px-5 py-2.5"><Person name={row.employeeName} detail={`${row.employeeId} · ${row.clientSite}`} /></td>
                  {COLUMNS.map(([key, label]) => (
                    <td key={key} data-label={label} className="px-5 py-2.5 text-right">
                      {key !== "available" ? row[key] : (
                        <Pill tone={row.available < 0 ? "red" : row.available <= 1 ? "orange" : "green"}>
                          {row.available < 0 ? `Over by ${-row.available}` : row.available}
                        </Pill>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              {rows.length === 0 && !error && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-ink-500 dark:text-ink-300">
                    {loading ? "Loading..." : "No employees found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager page={page} limit={PAGE_SIZE} total={rows.length} onChange={setPage} />
      </Panel>
    </>
  );
}
