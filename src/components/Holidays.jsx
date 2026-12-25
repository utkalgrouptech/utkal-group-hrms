import { useState } from "react";
import api from "../api/axios";
import { COMPANIES, companyName } from "../data/companies";
import useApi from "../hooks/useApi";
import { errorMessage, formatDay, todayStr } from "../utils/format";
import FormField from "./ui/FormField";
import Icon from "./ui/Icon";
import Modal from "./ui/Modal";
import Notice from "./ui/Notice";
import Panel from "./ui/Panel";
import Person from "./ui/Person";

const forWhom = (companies) => {
  if (!companies.length) return "All companies";
  const names = companies.slice(0, 2).map(companyName).join(", ");
  return companies.length > 2 ? `${names} and ${companies.length - 2} more` : names;
};

export default function Holidays() {
  const { data, error, loading, reload } = useApi("/policy/holidays");
  const [form, setForm] = useState(null); // { name, date, all, companies }
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [message, setMessage] = useState(null); // { type, text }

  const today = todayStr();
  const holidays = data?.holidays || [];
  const next = holidays.filter((holiday) => holiday.date >= today);
  const past = holidays.filter((holiday) => holiday.date < today);

  const add = async (event) => {
    event.preventDefault();
    if (!form.all && !form.companies.length) return setFormError("Choose at least one company.");
    try {
      setSaving(true);
      setFormError("");
      await api.post("/policy/holidays", { name: form.name, date: form.date, companies: form.all ? [] : form.companies });
      setMessage({ type: "success", text: `${form.name} added.` });
      setForm(null);
      await reload();
    } catch (err) {
      setFormError(errorMessage(err, "Could not add the holiday."));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (holiday) => {
    if (!window.confirm(`Remove ${holiday.name} on ${formatDay(holiday.date)}? Attendance already marked does not change.`)) return;
    try {
      setSaving(true);
      setMessage(null);
      await api.delete(`/policy/holidays/${holiday._id}`);
      setMessage({ type: "success", text: `${holiday.name} removed.` });
      await reload();
    } catch (err) {
      setMessage({ type: "error", text: errorMessage(err, "Could not remove the holiday.") });
    } finally {
      setSaving(false);
    }
  };

  const list = (rows) => (
    <ul className="divide-y divide-ink-100 border-t border-ink-100 dark:divide-ink-800 dark:border-ink-800">
      {rows.map((holiday) => (
        <li key={holiday._id} className="flex items-center justify-between gap-3 py-2.5">
          <Person name={holiday.name} detail={forWhom(holiday.companies)} />
          <span className="flex shrink-0 items-center gap-2 text-[13px] text-ink-600 dark:text-ink-300">
            {formatDay(holiday.date)}
            <button type="button" className="btn-ghost !px-2" aria-label={`Remove ${holiday.name}`} disabled={saving} onClick={() => remove(holiday)}>
              <Icon name="trash" size={16} />
            </button>
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <Panel
      title="Next holidays"
      subtitle="Filled in on the Attendance page as a paid day off. HR can change the people who work."
      action={
        <button
          type="button"
          className="btn-soft"
          onClick={() => {
            setFormError("");
            setMessage(null);
            setForm({ name: "", date: "", all: true, companies: [] });
          }}
        >
          <Icon name="plus" size={16} /> Add holiday
        </button>
      }
    >
      <div className="space-y-4">
        <Notice>{error}</Notice>
        <Notice type={message?.type}>{message?.text}</Notice>
        {next.length ? list(next) : (
          <p className="rounded-lg bg-brand-50/60 px-6 py-8 text-center text-sm text-ink-500 dark:bg-ink-800/40 dark:text-ink-300">
            {loading ? "Loading..." : "No holidays added yet."}
          </p>
        )}
        {past.length > 0 && (
          <details>
            <summary className="cursor-pointer text-sm font-medium text-brand-700 dark:text-brand-300">Earlier this year ({past.length})</summary>
            <div className="mt-3">{list(past)}</div>
          </details>
        )}
      </div>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title="Add holiday"
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setForm(null)}>Cancel</button>
            <button type="submit" form="holiday-form" className="btn-primary" disabled={saving}>Add holiday</button>
          </>
        }
      >
        {form && (
          <form id="holiday-form" onSubmit={add} className="space-y-4">
            <FormField label="Name" required maxLength={80} placeholder="Republic Day" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            <FormField label="Date" type="date" required value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
            <FormField label="For" value={form.all ? "all" : "some"} onChange={(event) => setForm({ ...form, all: event.target.value === "all" })}>
              <option value="all">All companies</option>
              <option value="some">Only some companies</option>
            </FormField>
            {!form.all && (
              <fieldset className="max-h-52 overflow-y-auto rounded-lg border border-ink-200 px-3 py-1.5 dark:border-ink-700">
                <legend className="sr-only">Companies</legend>
                {COMPANIES.map(({ code, name }) => (
                  <label key={code} className="flex min-h-9 items-center gap-2.5 text-sm text-ink-700 dark:text-ink-200">
                    <input
                      type="checkbox"
                      checked={form.companies.includes(code)}
                      onChange={(event) =>
                        setForm({ ...form, companies: event.target.checked ? [...form.companies, code] : form.companies.filter((item) => item !== code) })
                      }
                    />
                    {name}
                  </label>
                ))}
              </fieldset>
            )}
            <Notice>{formError}</Notice>
          </form>
        )}
      </Modal>
    </Panel>
  );
}
