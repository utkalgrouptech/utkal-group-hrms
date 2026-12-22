import { useState } from "react";
import api from "../api/axios";
import useApi from "../hooks/useApi";
import Modal from "./ui/Modal";
import Notice from "./ui/Notice";
import { companyName } from "../data/companies";
import { errorMessage } from "../utils/format";

// Must match generateEmployeeId in server/src/controllers/employeeController.js
const example = ({ prefix, separator, nextNumber, paddingLength }) =>
  `${prefix}${separator || ""}${String(nextNumber).padStart(Number(paddingLength) || 0, "0")}`;

export default function EmployeeCodeSettings() {
  const { data, error, loading, reload } = useApi("/employee-code");
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      setFormError("");
      await api.put(`/employee-code/${form.company}`, {
        prefix: form.prefix.trim(),
        nextNumber: Number(form.nextNumber),
        paddingLength: Number(form.paddingLength),
      });
      setForm(null);
      await reload();
    } catch (err) {
      setFormError(errorMessage(err, "Could not save the ID format."));
    } finally {
      setSaving(false);
    }
  };

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <section className="card p-6">
      <h3 className="card-title mb-1">Employee ID formats</h3>
      <p className="mb-4 text-xs text-ink-500 dark:text-ink-400">
        The ID each company gives to its next approved employee. Existing IDs never change.
      </p>
      <Notice>{error}</Notice>
      {loading && !data && <p className="text-sm text-ink-400">Loading...</p>}
      <ul className="divide-y divide-ink-100 dark:divide-ink-800">
        {(data?.configurations || []).map((config) => (
          <li key={config.company} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span className="text-ink-700 dark:text-ink-200">{companyName(config.company)}</span>
            <span className="flex items-center gap-3">
              <span className="font-medium tabular-nums text-ink-900 dark:text-white">{example(config)}</span>
              <button
                className="btn-ghost !px-2 !py-1 text-xs"
                aria-label={`Edit ID format for ${companyName(config.company)}`}
                onClick={() => {
                  setFormError("");
                  setForm({ ...config });
                }}
              >
                Edit
              </button>
            </span>
          </li>
        ))}
      </ul>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={`Employee ID — ${companyName(form?.company)}`}
        footer={
          <>
            <button className="btn-outline" onClick={() => setForm(null)}>Cancel</button>
            <button className="btn-primary" type="submit" form="code-form" disabled={saving}>Save</button>
          </>
        }
      >
        {form && (
          <form id="code-form" onSubmit={submit} className="space-y-4">
            <div>
              <label className="label" htmlFor="code-prefix">Prefix</label>
              <input id="code-prefix" className="input" maxLength={12} value={form.prefix} onChange={set("prefix")} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="code-next">Next number</label>
                <input id="code-next" type="number" min="1" step="1" required className="input" value={form.nextNumber} onChange={set("nextNumber")} />
              </div>
              <div>
                <label className="label" htmlFor="code-pad">Minimum digits</label>
                <input id="code-pad" type="number" min="0" max="12" step="1" required className="input" value={form.paddingLength} onChange={set("paddingLength")} />
              </div>
            </div>
            <p className="text-sm text-ink-600 dark:text-ink-300">
              Next ID: <strong>{example(form)}</strong>
            </p>
            <Notice>{formError}</Notice>
          </form>
        )}
      </Modal>
    </section>
  );
}
