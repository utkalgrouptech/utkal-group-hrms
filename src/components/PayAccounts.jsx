import { useState } from "react";
import api from "../api/axios";
import useApi from "../hooks/useApi";
import { companyName } from "../data/companies";
import { errorMessage } from "../utils/format";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import Notice from "./ui/Notice";

const EMPTY = { accountHolder: "", accountNumber: "", ifsc: "", bankName: "", uan: "", esiNumber: "" };
const lastFour = (number) => (number ? `•••• ${number.slice(-4)}` : "");

export default function PayAccounts({ company }) {
  const { data, error, loading, reload } = useApi(
    `/payroll/accounts${company ? `?company=${company}` : ""}`
  );
  const rows = data?.accounts || [];
  const [form, setForm] = useState(null); // { row, ...fields }
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const open = (row) => {
    setFormError("");
    setForm({
      row,
      ...Object.fromEntries(Object.keys(EMPTY).map((key) => [key, row.account?.[key] || ""])),
      ...(!row.account && { accountHolder: row.employeeName }),
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    try {
      setSaving(true);
      setFormError("");
      const { row, ...values } = form;
      await api.put(`/payroll/accounts/${row.employee}`, values);
      setForm(null);
      await reload();
    } catch (err) {
      setFormError(errorMessage(err, "Could not save the details."));
    } finally {
      setSaving(false);
    }
  };

  const missing = <span className="text-amber-700 dark:text-amber-300">Not added</span>;

  return (
    <>
      <Notice>{error}</Notice>
      <p className="text-sm text-ink-600 dark:text-ink-300">
        Only HQ can see these numbers. They are used in the sheets for the bank, PF and ESI.
      </p>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="table-head">
              {["Employee", "Bank account", "UAN (PF)", "ESI number"].map((title) => (
                <th key={title} className="p-4 font-medium">{title}</th>
              ))}
              <th className="p-4 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.employee} className="table-row">
                <td className="p-4">
                  <p className="font-medium text-ink-800 dark:text-ink-100">{row.employeeName}</p>
                  <p className="text-xs text-ink-400">
                    {row.employeeId} · {companyName(row.company)} · {row.clientSite}
                  </p>
                </td>
                <td className="p-4">
                  {lastFour(row.account?.accountNumber) || missing}
                  <p className="text-xs text-ink-400">
                    {[row.account?.bankName, row.account?.ifsc].filter(Boolean).join(" · ")}
                  </p>
                </td>
                <td className="p-4">{row.account?.uan || missing}</td>
                <td className="p-4">{row.account?.esiNumber || missing}</td>
                <td className="p-4 text-right">
                  <button className="btn-ghost !px-2 !py-1 text-xs" aria-label={`Edit pay details of ${row.employeeName}`} onClick={() => open(row)}>
                    {row.account ? "Edit" : "Add"}
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && !error && (
              <tr>
                <td colSpan={5} className="p-8 text-center text-ink-400">
                  {loading ? "Loading..." : "No approved employees yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={!!form}
        wide
        onClose={() => setForm(null)}
        title="Bank, PF and ESI"
        subtitle={form && `${form.row.employeeName} · ${form.row.employeeId}`}
        footer={
          <>
            <button className="btn-outline" onClick={() => setForm(null)}>Cancel</button>
            <button className="btn-primary" type="submit" form="account-form" disabled={saving}>Save details</button>
          </>
        }
      >
        {form && (
          <form id="account-form" onSubmit={submit} className="space-y-4" autoComplete="off">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Account holder" hint="As printed on the passbook" maxLength={120} value={form.accountHolder} onChange={set("accountHolder")} />
              <FormField label="Bank name" maxLength={120} value={form.bankName} onChange={set("bankName")} />
              <FormField label="Account number" inputMode="numeric" value={form.accountNumber} onChange={set("accountNumber")} />
              <FormField label="IFSC" placeholder="SBIN0001234" value={form.ifsc} onChange={set("ifsc")} />
              <FormField label="UAN for PF" hint="12 digits" inputMode="numeric" value={form.uan} onChange={set("uan")} />
              <FormField label="ESI number" hint="10 digits" inputMode="numeric" value={form.esiNumber} onChange={set("esiNumber")} />
            </div>
            <Notice>{formError}</Notice>
          </form>
        )}
      </Modal>
    </>
  );
}
