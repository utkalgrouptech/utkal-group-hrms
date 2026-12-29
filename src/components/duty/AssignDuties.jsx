import { useState } from "react";
import api from "../../api/axios";
import { errorMessage, plural, todayStr } from "../../utils/format";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Notice from "../ui/Notice";
import ShiftFields from "./ShiftFields";

const WEEKDAYS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [0, "Sun"]];

// One duty for many people and many days.
export default function AssignDuties({ people, chosen = [], shifts, posts, from, to, onClose, onDone }) {
  const [ids, setIds] = useState(() => new Set(chosen));
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ shift: "", workMode: "ONSITE", post: "", note: "", startDate: from, endDate: to });
  const [weekdays, setWeekdays] = useState(() => WEEKDAYS.map(([day]) => day));
  const [replace, setReplace] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const term = search.trim().toLowerCase();
  const shown = people.filter((person) =>
    [person.employeeName, person.employeeId, person.clientSite, person.designation].some((text) => String(text || "").toLowerCase().includes(term))
  );
  const allShown = shown.length > 0 && shown.every((person) => ids.has(person.employee));
  const pick = (list, on) => {
    const next = new Set(ids);
    list.forEach((person) => (on ? next.add(person.employee) : next.delete(person.employee)));
    setIds(next);
  };
  const toggleDay = (day) => setWeekdays(weekdays.includes(day) ? weekdays.filter((item) => item !== day) : [...weekdays, day]);

  const submit = async (event) => {
    event.preventDefault();
    if (!ids.size) return setError("Please choose at least one employee.");
    try {
      setSaving(true);
      setError("");
      const { data } = await api.post("/duties/assign", { ...form, employees: [...ids], weekdays, replace });
      await onDone(data.message);
    } catch (err) {
      setError(errorMessage(err, "Could not save the duties."));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      wide="extra"
      onClose={onClose}
      title="Assign duties"
      subtitle="One duty for many people and days"
      footer={
        <>
          <p className="mr-auto self-center text-sm text-ink-600 dark:text-ink-300" role="status">{plural(ids.size, "person", "people")} chosen</p>
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button type="submit" form="assign-form" className="btn-primary" disabled={saving}>{saving ? "Saving..." : "Assign"}</button>
        </>
      }
    >
      <form id="assign-form" onSubmit={submit} className="grid gap-6 lg:grid-cols-2">
        <fieldset className="min-w-0">
          <legend className="card-title mb-3 !text-sm">Employees</legend>
          <input type="search" aria-label="Search employees" className="input" placeholder="Name, ID, site or designation" value={search} onChange={(event) => setSearch(event.target.value)} />
          <label className="mt-2 flex min-h-10 items-center gap-2.5 px-3 text-sm font-medium text-ink-800 dark:text-ink-100">
            <input type="checkbox" checked={allShown} disabled={!shown.length} onChange={() => pick(shown, !allShown)} />
            {term ? `All ${shown.length} found` : `Everyone (${shown.length})`}
          </label>
          <ul className="max-h-[300px] divide-y divide-ink-100 overflow-y-auto rounded-lg border border-ink-100 dark:divide-ink-800 dark:border-ink-800">
            {shown.map((person) => (
              <li key={person.employee}>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 px-3 py-1.5 text-sm hover:bg-brand-50 dark:hover:bg-ink-800">
                  <input type="checkbox" checked={ids.has(person.employee)} onChange={(event) => pick([person], event.target.checked)} />
                  <span className="min-w-0">
                    <span className="block truncate text-ink-900 dark:text-white">{person.employeeName}</span>
                    <span className="block truncate text-xs text-ink-500 dark:text-ink-300">{[person.designation, person.clientSite].filter(Boolean).join(" · ")}</span>
                  </span>
                </label>
              </li>
            ))}
            {!shown.length && <li className="px-3 py-6 text-center text-sm text-ink-500 dark:text-ink-300">Nobody matches.</li>}
          </ul>
        </fieldset>

        <div className="min-w-0 space-y-4">
          <ShiftFields form={form} shifts={shifts} posts={posts} clearLabel="Remove what is planned" onChange={setForm} />
          <div className="grid grid-cols-2 gap-3">
            <FormField label="From" type="date" required min={todayStr()} value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value, endDate: form.endDate < event.target.value ? event.target.value : form.endDate })} />
            <FormField label="To" type="date" required min={form.startDate} value={form.endDate} onChange={(event) => setForm({ ...form, endDate: event.target.value })} />
          </div>
          <div role="group" aria-label="Days of the week">
            <p className="label">On these days</p>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map(([day, name]) => {
                const on = weekdays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleDay(day)}
                    className={`h-10 min-w-11 flex-1 rounded-lg border text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                      on ? "border-brand-700 bg-brand-700 text-white dark:border-brand-500 dark:bg-brand-500" : "border-ink-200 text-ink-600 hover:bg-brand-50 dark:border-ink-700 dark:text-ink-300 dark:hover:bg-ink-800"
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </div>
          {form.shift !== "CLEAR" && (
            <label className="flex items-start gap-2.5 text-sm text-ink-700 dark:text-ink-200">
              <input type="checkbox" className="mt-0.5" checked={replace} onChange={(event) => setReplace(event.target.checked)} />
              <span>Also change days that are already planned</span>
            </label>
          )}
          <p className="text-xs text-ink-500 dark:text-ink-300">Days with approved leave are skipped.</p>
          <Notice>{error}</Notice>
        </div>
      </form>
    </Modal>
  );
}
