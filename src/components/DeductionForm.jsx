import { useState } from "react";
import api from "../api/axios";
import { addDays, currentMonth, errorMessage, fullMonth, inr, todayStr } from "../utils/format";
import EmployeeSelect from "./ui/EmployeeSelect";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import Notice from "./ui/Notice";

const EXAMPLES = {
  FINE: "Such as Sleeping on duty on 4 December",
  DAMAGE: "Such as Broken radio set",
  ADVANCE: "Such as Festival advance",
  UNIFORM: "Such as Second pair of shoes",
};

export default function DeductionForm({ kinds, isHQ, onClose, onDone }) {
  const [form, setForm] = useState({ employee: "", kind: "FINE", reason: "", date: todayStr(), amount: "", months: "1", startMonth: currentMonth(), heard: false });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  const fine = form.kind === "FINE";
  const monthly = Math.round(Number(form.amount) / Number(form.months));

  const submit = async (event) => {
    event.preventDefault();
    try {
      setSaving(true);
      setError("");
      const { data } = await api.post("/deductions", { ...form, amount: Number(form.amount), months: fine ? 1 : Number(form.months) });
      await onDone(data.message);
    } catch (err) {
      setError(errorMessage(err, "Could not save the deduction."));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="Add deduction"
      subtitle="Taken from the salary when the payslip is made"
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button type="submit" form="deduction-form" className="btn-primary" disabled={saving}>{isHQ ? "Save as approved" : "Send to HQ"}</button>
        </>
      }
    >
      <form id="deduction-form" onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="deduction-employee">Employee *</label>
            <EmployeeSelect id="deduction-employee" value={form.employee} onChange={(employee) => setForm({ ...form, employee })} />
          </div>
          <FormField label="For" value={form.kind} onChange={set("kind")}>
            {Object.entries(kinds).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </FormField>
          <FormField label="Reason (shown on the payslip)" className="sm:col-span-2" required maxLength={300} placeholder={EXAMPLES[form.kind]} value={form.reason} onChange={set("reason")} />
          <FormField label={form.kind === "ADVANCE" ? "Given on" : "Happened on"} type="date" required max={todayStr()} value={form.date} onChange={set("date")} />
          <FormField label="Amount (₹)" type="number" min="1" step="1" required value={form.amount} onChange={set("amount")} />
          <FormField label="First salary month" type="month" required min={addDays(`${currentMonth()}-01`, -1).slice(0, 7)} value={form.startMonth} onChange={set("startMonth")} />
          {!fine && (
            <FormField label="Over how many months" type="number" min="1" max="36" step="1" required hint={monthly > 0 && Number(form.months) > 1 ? `About ${inr(monthly)} a month` : undefined} value={form.months} onChange={set("months")} />
          )}
        </div>
        {fine && (
          <>
            <label className="flex items-start gap-2.5 text-sm text-ink-700 dark:text-ink-200">
              <input type="checkbox" className="mt-0.5" required checked={form.heard} onChange={(event) => setForm({ ...form, heard: event.target.checked })} />
              <span>The employee was asked to explain before this fine *</span>
            </label>
            <Notice type="warning">
              By law, all fines of a month together may take at most 3% of that month&apos;s wages. On a monthly pay of ₹15,000 that is ₹450.
            </Notice>
          </>
        )}
        {form.startMonth && form.startMonth < currentMonth() && (
          <p className="text-xs text-ink-500 dark:text-ink-300">If the payslip of {fullMonth(form.startMonth)} is already finalized, it starts with the next one.</p>
        )}
        <Notice>{error}</Notice>
      </form>
    </Modal>
  );
}
