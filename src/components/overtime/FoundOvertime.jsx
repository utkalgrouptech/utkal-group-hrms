import { useState } from "react";
import api from "../../api/axios";
import { errorMessage, plural, shortDay, weekday } from "../../utils/format";
import FormField from "../ui/FormField";
import Notice from "../ui/Notice";
import Pager from "../ui/Pager";
import Panel from "../ui/Panel";
import Person from "../ui/Person";

const PAGE_SIZE = 20;
const MOST = 500; // entries the server takes at once
const keyOf = (item) => `${item.employee}|${item.date}`;

// Extra hours the attendance times show, which nobody has entered yet.
export default function FoundOvertime({ found, rules, isHQ, onDone }) {
  const [chosen, setChosen] = useState(() => new Set());
  const [hours, setHours] = useState({}); // only what was changed
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [least, setLeast] = useState("0.5");
  const [page, setPage] = useState(1);
  const term = search.trim().toLowerCase();
  const shown = found.filter(
    (item) => item.hours >= Number(least) && [item.employeeName, item.employeeId, item.clientSite].some((text) => String(text || "").toLowerCase().includes(term))
  );
  // Only what the filters show can be chosen
  const all = shown.length > 0 && shown.every((item) => chosen.has(keyOf(item)));
  const picked = shown.filter((item) => chosen.has(keyOf(item)));

  const toggle = (item) => {
    const next = new Set(chosen);
    if (!next.delete(keyOf(item))) next.add(keyOf(item));
    setChosen(next);
  };

  const submit = async (event) => {
    event.preventDefault();
    try {
      setSaving(true);
      setError("");
      const records = picked.map((item) => ({ employee: item.employee, date: item.date, hours: Number(hours[keyOf(item)] ?? item.hours), reason }));
      const { data } = await api.post("/overtime", { records: records.slice(0, MOST) });
      setChosen(new Set());
      setReason("");
      await onDone(data);
    } catch (err) {
      setError(errorMessage(err, "Could not save. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel
      flush
      title="Found in attendance"
      subtitle={`${plural(found.length, "day")} longer than the planned duty, or than ${rules.normalHours} hours where no duty is planned. Counted in half hours.`}
      action={
        <div className="flex w-full flex-wrap items-end gap-2.5 sm:w-auto">
          <FormField label="Search" type="search" className="min-w-0 flex-1 sm:w-48" placeholder="Name, ID or site" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          <FormField label="Show" className="w-[150px]" value={least} onChange={(event) => { setLeast(event.target.value); setPage(1); }}>
            <option value="0.5">All</option>
            <option value="1">1 hour or more</option>
            <option value="2">2 hours or more</option>
            <option value="4">4 hours or more</option>
          </FormField>
        </div>
      }
    >
      <form onSubmit={submit}>
        <div className="relative overflow-x-auto">
          <table className="table-cards w-full min-w-[760px] text-sm">
            <thead>
              <tr className="table-head">
                <th className="w-12 py-3 pl-5"><input type="checkbox" aria-label="Choose all" checked={all} onChange={() => setChosen(all ? new Set() : new Set(shown.map(keyOf)))} /></th>
                <th className="px-3 py-3">Employee</th>
                <th className="px-3 py-3">Date</th>
                <th className="px-3 py-3">In and out</th>
                <th className="px-3 py-3">Duty</th>
                <th className="px-5 py-3">Overtime hours</th>
              </tr>
            </thead>
            <tbody>
              {shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((item) => {
                const key = keyOf(item);
                return (
                  <tr key={key} className="table-row tabular-nums">
                    <td className="py-2.5 pl-5 max-sm:!w-auto">
                      <input type="checkbox" aria-label={`Choose ${item.employeeName}, ${shortDay(item.date)}`} checked={chosen.has(key)} onChange={() => toggle(item)} />
                    </td>
                    <td className="px-3 py-2.5"><Person name={item.employeeName} detail={isHQ ? item.clientSite : item.employeeId} /></td>
                    <td className="whitespace-nowrap px-3 py-2.5">{weekday(item.date)}, {shortDay(item.date)}</td>
                    <td data-label="In and out" className="whitespace-nowrap px-3 py-2.5">{item.checkIn} – {item.checkOut}</td>
                    <td data-label="Duty" className="px-3 py-2.5">{item.dayOff ? "Day off" : item.dutyName || "Not planned"}</td>
                    <td data-label="Overtime hours" className="px-5 py-2.5">
                      <input type="number" min="0.5" max="16" step="0.5" required aria-label={`Overtime hours of ${item.employeeName}, ${shortDay(item.date)}`} className="input !w-24" value={hours[key] ?? item.hours} onChange={(event) => setHours({ ...hours, [key]: event.target.value })} />
                    </td>
                  </tr>
                );
              })}
              {!shown.length && <tr><td colSpan={6} className="px-5 py-8 text-center text-ink-500 dark:text-ink-300">Nothing matches.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pager page={page} limit={PAGE_SIZE} total={shown.length} onChange={setPage} />
        <div className="flex flex-wrap items-center gap-2.5 border-t border-ink-100 px-5 py-3.5 dark:border-ink-800">
          <input aria-label="Reason" className="input min-w-0 flex-1 sm:max-w-sm" placeholder="Reason, such as Extra shift (optional)" maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />
          <button type="submit" className="btn-primary" disabled={saving || !picked.length}>
            {isHQ ? "Approve" : "Send to HQ"}{picked.length ? ` (${Math.min(picked.length, MOST)})` : ""}
          </button>
          {error && <div className="w-full"><Notice>{error}</Notice></div>}
        </div>
      </form>
    </Panel>
  );
}
