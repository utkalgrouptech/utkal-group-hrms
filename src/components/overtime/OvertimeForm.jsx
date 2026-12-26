import { useState } from "react";
import api from "../../api/axios";
import { errorMessage, todayStr } from "../../utils/format";
import EmployeeSelect from "../ui/EmployeeSelect";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Notice from "../ui/Notice";

// Overtime entered by hand, for a day without in and out times.
export default function OvertimeForm({ month, isHQ, onClose, onDone }) {
  const today = todayStr();
  const [form, setForm] = useState({ employee: "", date: today.startsWith(month) ? today : `${month}-01`, hours: "", reason: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const submit = async (event) => {
    event.preventDefault();
    try {
      setSaving(true);
      setError("");
      const { data } = await api.post("/overtime", { records: [{ ...form, hours: Number(form.hours) }] });
      await onDone(data);
    } catch (err) {
      setError(errorMessage(err, "Could not save the overtime."));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Add overtime"
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button type="submit" form="overtime-form" className="btn-primary" disabled={saving}>{isHQ ? "Save as approved" : "Send to HQ"}</button>
        </>
      }
    >
      <form id="overtime-form" onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="overtime-employee">Employee *</label>
          <EmployeeSelect id="overtime-employee" value={form.employee} onChange={(employee) => setForm({ ...form, employee })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Date" type="date" required max={today} value={form.date} onChange={set("date")} />
          <FormField label="Extra hours" type="number" min="0.5" max="16" step="0.5" required value={form.hours} onChange={set("hours")} />
        </div>
        <FormField label="Reason" required maxLength={300} placeholder="Such as Reliever did not come" value={form.reason} onChange={set("reason")} />
        <p className="text-xs text-ink-500 dark:text-ink-300">The person must be marked present or half day on this date.</p>
        <Notice>{error}</Notice>
      </form>
    </Modal>
  );
}
