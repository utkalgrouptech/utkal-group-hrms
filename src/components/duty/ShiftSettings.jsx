import { useState } from "react";
import api from "../../api/axios";
import { errorMessage } from "../../utils/format";
import ActionMenu from "../ui/ActionMenu";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Notice from "../ui/Notice";

const EMPTY = { name: "", startTime: "", endTime: "", breakMinutes: 0 };

// The shift times HR can choose from, for the whole group.
export default function ShiftSettings({ shifts, onChanged, onClose }) {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const run = async (request) => {
    try {
      setSaving(true);
      setMessage(null);
      const { data } = await request();
      setForm(EMPTY);
      setMessage({ type: "success", text: data.message });
      await onChanged();
    } catch (err) {
      setMessage({ type: "error", text: errorMessage(err, "Could not save the shift.") });
    } finally {
      setSaving(false);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    const values = { name: form.name, startTime: form.startTime, endTime: form.endTime, breakMinutes: Number(form.breakMinutes) };
    run(() => (form._id ? api.put(`/duties/shifts/${form._id}`, values) : api.post("/duties/shifts", values)));
  };

  return (
    <Modal open wide onClose={onClose} title="Shift times" subtitle="Used by every site">
      <div className="space-y-5">
        <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100 dark:divide-ink-800 dark:border-ink-800">
          {shifts.map((shift) => (
            <li key={shift._id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <span>
                <span className="font-semibold text-ink-900 dark:text-white">{shift.name}</span>
                <span className="block text-[13px] text-ink-600 dark:text-ink-300">
                  {shift.startTime} to {shift.endTime}{shift.endTime < shift.startTime ? " next day" : ""}{shift.breakMinutes ? `, ${shift.breakMinutes} min break` : ""}
                </span>
              </span>
              <ActionMenu
                label={`More for ${shift.name}`}
                items={[
                  { label: "Change", icon: "edit", onClick: () => { setMessage(null); setForm(shift); } },
                  { label: "Remove", icon: "trash", danger: true, disabled: shifts.length < 2, onClick: () => run(() => api.delete(`/duties/shifts/${shift._id}`)) },
                ]}
              />
            </li>
          ))}
        </ul>
        <form onSubmit={submit} className="space-y-4 rounded-lg bg-ink-50 p-4 dark:bg-ink-950/40">
          <p className="card-title !text-sm">{form._id ? "Change shift" : "Add a shift"}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <FormField label="Name" className="col-span-2 sm:col-span-1" required maxLength={40} value={form.name} onChange={set("name")} />
            <FormField label="Starts" type="time" required value={form.startTime} onChange={set("startTime")} />
            <FormField label="Ends" type="time" required value={form.endTime} onChange={set("endTime")} />
            <FormField label="Break (minutes)" type="number" min="0" max="240" step="1" required value={form.breakMinutes} onChange={set("breakMinutes")} />
          </div>
          <div className="flex justify-end gap-2">
            {form._id && <button type="button" className="btn-outline" onClick={() => setForm(EMPTY)}>Cancel</button>}
            <button type="submit" className="btn-primary" disabled={saving}>{form._id ? "Save shift" : "Add shift"}</button>
          </div>
          <p className="text-xs text-ink-500 dark:text-ink-300">New times also change duties planned from tomorrow. The break is not counted as work.</p>
        </form>
        <Notice type={message?.type}>{message?.text}</Notice>
      </div>
    </Modal>
  );
}
