import { useState } from "react";
import api from "../api/axios";
import { errorMessage, inr, plural, todayStr } from "../utils/format";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import Notice from "./ui/Notice";

export const MODES = { BANK: "Bank transfer", UPI: "UPI", CHEQUE: "Cheque", CASH: "Cash" };

/**
 * Records that salaries or settlements were paid. It sends no money.
 * @param items  [{ _id, type: "SALARY" | "SETTLEMENT", amount, employeeName }]
 */
export default function MarkPaid({ items, onClose, onDone }) {
  const [form, setForm] = useState({ mode: "BANK", reference: "", paidOn: todayStr() });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [left, setLeft] = useState(items); // after a problem half way, only the rest
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  const total = left.reduce((sum, item) => sum + item.amount, 0);

  const submit = async (event) => {
    event.preventDefault();
    const salaries = left.filter((item) => item.type === "SALARY");
    let open = left;
    try {
      setSaving(true);
      setError("");
      if (salaries.length) {
        await api.post("/payroll/status", { ids: salaries.map(({ _id }) => _id), status: "PAID", ...form });
        open = open.filter((item) => item.type !== "SALARY");
      }
      for (const item of [...open]) {
        await api.post(`/exits/${item._id}/status`, { status: "PAID", ...form });
        open = open.filter(({ _id }) => _id !== item._id);
      }
      await onDone(`${plural(items.length, "payment")} marked as paid.`);
    } catch (err) {
      setLeft(open);
      setError(`${open.length < items.length ? `${items.length - open.length} saved. ` : ""}${errorMessage(err, "Could not save. Please try again.")}`);
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={saving ? () => {} : onClose}
      title="Mark as paid"
      subtitle={left.length === 1 ? left[0].employeeName : plural(left.length, "payment")}
      footer={
        <>
          <button type="button" className="btn-outline" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="submit" form="paid-form" className="btn-primary" disabled={saving}>{saving ? "Saving..." : "Mark as paid"}</button>
        </>
      }
    >
      <form id="paid-form" onSubmit={submit} className="space-y-4">
        <p className="font-display text-2xl font-bold text-brand-700 dark:text-white">{total < 0 ? `Received ${inr(-total)}` : inr(total)}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Paid by" value={form.mode} onChange={set("mode")}>
            {Object.entries(MODES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </FormField>
          <FormField label="Paid on" type="date" required max={todayStr()} value={form.paidOn} onChange={set("paidOn")} />
        </div>
        <FormField label="Reference (optional)" placeholder="UTR, batch or cheque number" maxLength={80} value={form.reference} onChange={set("reference")} />
        <Notice type="warning">This only records the payment. It sends no money and cannot be undone.</Notice>
        <Notice>{error}</Notice>
      </form>
    </Modal>
  );
}
