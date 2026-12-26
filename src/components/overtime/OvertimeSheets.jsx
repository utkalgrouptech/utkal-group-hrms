import { useState } from "react";
import { companyName } from "../../data/companies";
import { downloadFile } from "../../utils/download";
import { fullMonth } from "../../utils/format";
import { saveXlsx } from "../../utils/xlsx";
import Icon from "../ui/Icon";
import Modal from "../ui/Modal";
import Notice from "../ui/Notice";

const showDate = (date) => date.split("-").reverse().join("-");

// The overtime sheet of a month: to print and sign, or as Excel.
export default function OvertimeSheets({ month, query, records, pay, onClose }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const approved = records.filter((item) => item.status === "APPROVED");

  const byDay = () => {
    const rows = approved.map((item) => [
      item.employeeId, item.employeeName, companyName(item.company), item.clientSite, item.designation, showDate(item.date),
      item.dayOff ? "Day off" : item.dutyName || "Normal day", item.checkIn, item.checkOut, item.normalHours, item.hours,
      ...(pay ? [item.rate, item.amount] : []), item.reason,
    ]);
    saveXlsx(
      [["Employee ID", "Name", "Company", "Site", "Designation", "Date", "Duty", "In", "Out", "Normal hours", "Overtime hours", ...(pay ? ["Rate an hour", "Amount"] : []), "Reason"], ...rows],
      `Overtime by day ${month}.xlsx`,
      "Overtime by day"
    );
  };

  const byPerson = () => {
    const people = new Map();
    approved.forEach((item) => {
      const row = people.get(item.employee) || { ...item, days: 0, hours: 0, amount: 0 };
      people.set(item.employee, { ...row, days: row.days + 1, hours: row.hours + item.hours, amount: row.amount + (item.amount || 0) });
    });
    const rows = [...people.values()].sort((a, b) => a.employeeName.localeCompare(b.employeeName));
    const total = (key) => rows.reduce((sum, row) => sum + row[key], 0);
    saveXlsx(
      [
        ["Employee ID", "Name", "Company", "Site", "Designation", "Days", "Overtime hours", ...(pay ? ["Rate an hour", "Amount"] : [])],
        ...rows.map((row) => [row.employeeId, row.employeeName, companyName(row.company), row.clientSite, row.designation, row.days, row.hours, ...(pay ? [row.rate, row.amount] : [])]),
        ["", "Total", "", "", "", total("days"), total("hours"), ...(pay ? ["", total("amount")] : [])],
      ],
      `Overtime by person ${month}.xlsx`,
      "Overtime by person"
    );
  };

  const run = async (key, work) => {
    try {
      setBusy(key);
      setError("");
      await work();
    } catch (err) {
      setError(err.message || "Could not make this sheet.");
    } finally {
      setBusy("");
    }
  };

  const SHEETS = [
    ["pdf", "Sheet to sign (PDF)", "One page for each site, with a line for the employee's signature.", () => downloadFile(`/overtime/pdf?${query}`, `Overtime sheet ${month}.pdf`), true],
    ["person", "By person (Excel)", "Total days and hours of each person.", byPerson, approved.length > 0],
    ["day", "By day (Excel)", "Every approved entry with in and out times.", byDay, approved.length > 0],
  ];

  return (
    <Modal open wide title="Overtime sheet" subtitle={fullMonth(month)} onClose={onClose}>
      <div className="space-y-4">
        <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100 dark:divide-ink-800 dark:border-ink-800">
          {SHEETS.map(([key, name, detail, work, ready]) => (
            <li key={key} className="flex items-center justify-between gap-4 p-4">
              <div>
                <p className="text-sm font-medium text-ink-800 dark:text-ink-100">{name}</p>
                <p className="mt-0.5 text-xs text-ink-500 dark:text-ink-400">{detail}</p>
              </div>
              <button type="button" className="btn-outline shrink-0" disabled={Boolean(busy) || !ready} aria-label={`Download ${name}`} onClick={() => run(key, work)}>
                <Icon name="download" size={16} /> {busy === key ? "Wait..." : "Download"}
              </button>
            </li>
          ))}
        </ul>
        {!approved.length && <Notice type="warning">No overtime is approved for this month yet.</Notice>}
        <Notice>{error}</Notice>
      </div>
    </Modal>
  );
}
