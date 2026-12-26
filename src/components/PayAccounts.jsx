import { useState } from "react";
import api from "../api/axios";
import useApi from "../hooks/useApi";
import { companyName } from "../data/companies";
import { errorMessage } from "../utils/format";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import Notice from "./ui/Notice";
import Pager from "./ui/Pager";
import Panel from "./ui/Panel";
import Person from "./ui/Person";
import Pill from "./ui/Pill";

const PAGE_SIZE = 20;
const EMPTY = { accountHolder: "", accountNumber: "", ifsc: "", bankName: "", uan: "", esiNumber: "" };
const lastFour = (number) => (number ? `•••• ${number.slice(-4)}` : "");

export default function PayAccounts({ company, canEdit }) {
  const { data, error, loading, reload } = useApi(
    `/payroll/accounts${company ? `?company=${company}` : ""}`
  );
  const rows = data?.accounts || [];
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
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

  const missing = <Pill tone="orange">Not added</Pill>;
  const withoutBank = rows.filter((row) => !row.account?.accountNumber).length;
  const term = search.trim().toLowerCase();
  // People without a bank account come first: they are left out of the bank sheet
  const shown = rows
    .filter((row) =>
      [row.employeeName, row.employeeId, row.clientSite, companyName(row.company)].some((text) =>
        String(text || "").toLowerCase().includes(term)
      )
    )
    .sort((a, b) => Boolean(a.account?.accountNumber) - Boolean(b.account?.accountNumber));

  return (
    <>
      <Notice>{error}</Notice>
      <Panel
        flush
        title="Bank, PF and ESI numbers"
        subtitle={`${canEdit ? "Only HQ and Accounts can see these." : "Ask HQ to add or change these."}${data ? (withoutBank ? ` ${withoutBank} of ${rows.length} people have no bank account added.` : " Everyone has a bank account.") : ""}`}
        action={<FormField label="Search" type="search" className="w-full sm:w-64" placeholder="Name, ID or site" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />}
      >
      <div className="relative overflow-x-auto">
        <table className="table-cards w-full min-w-[820px] text-sm">
          <thead>
            <tr className="table-head">
              <th className="px-5 py-3">Employee</th>
              <th className="px-3 py-3">Bank account</th>
              <th className="px-3 py-3">UAN (PF)</th>
              <th className="px-3 py-3">ESI number</th>
              <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((row) => (
              <tr key={row.employee} className="table-row">
                <td className="px-5 py-2.5"><Person name={row.employeeName} detail={`${row.employeeId} · ${row.clientSite}`} /></td>
                <td data-label="Bank" className="px-3 py-2.5">
                  {(canEdit ? lastFour(row.account?.accountNumber) : row.account?.accountNumber) || missing}
                  <p className="text-xs text-ink-500 dark:text-ink-300">
                    {[row.account?.bankName, row.account?.ifsc].filter(Boolean).join(" · ")}
                  </p>
                </td>
                <td data-label="UAN" className="px-3 py-2.5 tabular-nums">{row.account?.uan || missing}</td>
                <td data-label="ESI" className="px-3 py-2.5 tabular-nums">{row.account?.esiNumber || missing}</td>
                <td className="px-5 py-2.5 text-right">
                  {canEdit && (
                    <button type="button" className="btn-soft" aria-label={`Edit pay details of ${row.employeeName}`} onClick={() => open(row)}>
                      {row.account ? "Edit" : "Add"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {shown.length === 0 && !error && (
              <tr>
                <td colSpan={5} className="px-5 py-10 text-center text-ink-500 dark:text-ink-300">
                  {loading ? "Loading..." : rows.length ? "Nobody matches." : "No approved employees yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} limit={PAGE_SIZE} total={shown.length} onChange={setPage} />
      </Panel>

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
