import { useState } from "react";
import PageHeader from "../components/ui/PageHeader";
import api from "../api/axios";
import { useAuth, ROLES } from "../context/AuthContext";
import useApi from "../hooks/useApi";
import Badge from "../components/ui/Badge";
import CompanySelect from "../components/ui/CompanySelect";
import Modal from "../components/ui/Modal";
import Notice from "../components/ui/Notice";
import Tabs from "../components/ui/Tabs";
import Icon from "../components/ui/Icon";
import PayAccounts from "../components/PayAccounts";
import PayrollExport from "../components/PayrollExport";
import { companyName } from "../data/companies";
import { downloadFile } from "../utils/download";
import { currentMonth, errorMessage, inr, titleCase } from "../utils/format";

const SALARY_FIELDS = [
  ["basic", "Basic (₹ per month)"],
  ["hra", "HRA (₹)"],
  ["otherAllowances", "Other allowances (₹)"],
  ["professionalTax", "Professional tax (₹)"],
];

const query = (values) =>
  new URLSearchParams(Object.entries(values).filter(([, value]) => value)).toString();

function EmployeeCell({ row }) {
  return (
    <td className="p-4">
      <p className="font-medium text-ink-800 dark:text-ink-100">{row.employeeName}</p>
      <p className="text-xs text-ink-400">
        {row.employeeId} · {companyName(row.company)} · {row.clientSite}
      </p>
    </td>
  );
}

export default function Payroll() {
  const { user } = useAuth();
  const isHQ = user.role !== ROLES.HR;
  const [tab, setTab] = useState("payslips");
  const [company, setCompany] = useState("");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payroll"
        subtitle={
          isHQ
            ? "Prepare monthly payslips and set employee salaries."
            : "Finalized payslips for your site."
        }
      >
        {isHQ && (
          <>
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[["payslips", "Payslips"], ["salaries", "Salary setup"], ["accounts", "Bank, PF and ESI"]]}
            />
            <CompanySelect value={company} onChange={setCompany} />
          </>
        )}
      </PageHeader>
      {tab === "payslips" && <Payslips company={company} isHQ={isHQ} />}
      {tab === "salaries" && <Salaries company={company} />}
      {tab === "accounts" && <PayAccounts company={company} />}
    </div>
  );
}

function Payslips({ company, isHQ }) {
  const [month, setMonth] = useState(currentMonth());
  const { data, error, loading, reload } = useApi(month ? `/payroll?${query({ month, company })}` : null);
  const payslips = data?.payslips || [];
  // Salaries in a final settlement are paid from Exits & Settlement.
  const idsWith = (status) => payslips.filter((p) => p.status === status && !p.exit).map((p) => p._id);
  const drafts = idsWith("DRAFT");
  const finalized = idsWith("FINALIZED");
  const incomplete = payslips.filter((p) => p.status === "DRAFT" && p.unmarkedDays > 0).length;

  const [editing, setEditing] = useState(null);
  const [confirming, setConfirming] = useState(null); // { ids, status, title, text }
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [result, setResult] = useState(null);

  const run = async (request, done = () => {}) => {
    try {
      setBusy(true);
      setActionError("");
      setResult(null);
      const response = await request();
      if (response) setResult(response.data);
      done();
      if (response) await reload();
    } catch (err) {
      setActionError(errorMessage(err, err.response ? "Could not save. Please try again." : err.message));
    } finally {
      setBusy(false);
    }
  };

  const confirm = (ids, status, title, text) => {
    setActionError("");
    setConfirming({ ids, status, title, text });
  };

  const saveEdit = (e) => {
    e.preventDefault();
    run(
      () =>
        api.patch(`/payroll/${editing._id}`, {
          bonus: Number(editing.bonus),
          otherDeductions: Number(editing.otherDeductions),
          remarks: editing.remarks,
        }),
      () => setEditing(null)
    );
  };

  return (
    <>
      <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex flex-wrap items-end gap-6">
          <div>
            <label className="label" htmlFor="payroll-month">Month</label>
            <input id="payroll-month" type="month" className="input" max={currentMonth()} value={month} onChange={(e) => setMonth(e.target.value)} />
          </div>
          <div>
            <p className="text-xs text-ink-500 dark:text-ink-400">Total net pay</p>
            <p className="mt-1 font-display text-2xl font-bold text-brand-700 dark:text-white">{inr(data?.totalNetPay)}</p>
          </div>
        </div>
        {isHQ && (
          <div className="flex flex-wrap gap-2">
            <button className="btn-outline" disabled={!month} onClick={() => setExporting(true)}>
              <Icon name="download" size={16} /> Download sheets
            </button>
            <button className="btn-outline" disabled={busy || !month} onClick={() => run(() => api.post("/payroll/generate", { month, company }))}>
              {busy ? "Working..." : payslips.length ? "Recalculate drafts" : "Generate payslips"}
            </button>
            {drafts.length > 0 && (
              <button className="btn-primary" disabled={busy} onClick={() => confirm(drafts, "FINALIZED", `Finalize ${drafts.length} payslip(s)?`, "Amounts are locked and Site HR can see them. You can reopen a payslip until it is marked as paid.")}>
                Finalize {drafts.length}
              </button>
            )}
            {finalized.length > 0 && (
              <button className="btn-primary" disabled={busy} onClick={() => confirm(finalized, "PAID", `Mark ${finalized.length} payslip(s) as paid?`, "This only records that salaries were paid. It does not send any money, and it cannot be undone.")}>
                Mark {finalized.length} paid
              </button>
            )}
          </div>
        )}
      </div>

      <Notice>{error || (!editing && !confirming && actionError)}</Notice>
      <Notice type="success">{result?.message}</Notice>
      {result?.missingSalary?.length > 0 && (
        <Notice type="warning">
          Skipped because no salary is set (use the Salary setup tab): {result.missingSalary.join(", ")}
        </Notice>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="table-head">
              {["Employee", "Paid days", "Earnings", "Deductions", "Net pay", "Status"].map((h) => (
                <th key={h} className="p-4 font-medium">{h}</th>
              ))}
              <th className="p-4 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {payslips.map((slip) => (
              <tr key={slip._id} className="table-row">
                <EmployeeCell row={slip} />
                <td className="p-4">
                  {slip.paidDays} / {slip.daysInMonth}
                  {slip.unmarkedDays > 0 && (
                    <p className="text-xs text-amber-700 dark:text-amber-300">{slip.unmarkedDays} not marked</p>
                  )}
                </td>
                <td className="p-4">{inr(slip.grossEarnings)}</td>
                <td className="p-4">{inr(slip.totalDeductions)}</td>
                <td className={`p-4 font-semibold ${slip.netPay < 0 ? "text-red-600" : "text-ink-900 dark:text-white"}`}>{inr(slip.netPay)}</td>
                <td className="p-4">
                  <Badge status={titleCase(slip.status)} />
                  {slip.exit && <p className="mt-1 text-xs text-ink-400">Final settlement</p>}
                </td>
                <td className="p-4">
                  <div className="flex justify-end gap-2">
                    {isHQ && slip.status === "DRAFT" && (
                      <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => { setActionError(""); setEditing({ ...slip }); }}>Adjust</button>
                    )}
                    {isHQ && slip.status === "FINALIZED" && !slip.exit && (
                      <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => confirm([slip._id], "DRAFT", "Reopen this payslip?", "It goes back to draft so it can be changed.")}>Reopen</button>
                    )}
                    <button
                      className="btn-ghost !px-2 !py-1 text-xs !text-brand-700 dark:!text-brand-400"
                      disabled={busy}
                      onClick={() => run(() => downloadFile(`/payroll/${slip._id}/pdf`, `Payslip-${slip.employeeId}-${slip.month}.pdf`))}
                    >
                      PDF
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {payslips.length === 0 && !error && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-ink-400">
                  {loading ? "Loading..." : isHQ ? "No payslips for this month yet." : "No finalized payslips for this month."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {exporting && (
        <PayrollExport month={month} company={company} onClose={() => setExporting(false)} />
      )}

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={`Adjust payslip — ${editing?.employeeName || ""}`}
        footer={
          <>
            <button className="btn-outline" onClick={() => setEditing(null)}>Cancel</button>
            <button className="btn-primary" type="submit" form="payslip-form" disabled={busy}>Save</button>
          </>
        }
      >
        {editing && (
          <form id="payslip-form" onSubmit={saveEdit} className="space-y-4">
            {[["bonus", "Bonus / overtime (₹)"], ["otherDeductions", "Other deductions: advance, penalty, PPE (₹)"]].map(([key, label]) => (
              <div key={key}>
                <label className="label" htmlFor={`slip-${key}`}>{label}</label>
                <input id={`slip-${key}`} type="number" min="0" step="1" required className="input" value={editing[key]} onChange={(e) => setEditing({ ...editing, [key]: e.target.value })} />
              </div>
            ))}
            <div>
              <label className="label" htmlFor="slip-remarks">Remarks (shown on the payslip)</label>
              <input id="slip-remarks" className="input" maxLength={500} value={editing.remarks} onChange={(e) => setEditing({ ...editing, remarks: e.target.value })} />
            </div>
            <Notice>{actionError}</Notice>
          </form>
        )}
      </Modal>

      <Modal
        open={!!confirming}
        onClose={() => setConfirming(null)}
        title={confirming?.title}
        footer={
          <>
            <button className="btn-outline" onClick={() => setConfirming(null)}>Cancel</button>
            <button
              className="btn-primary"
              disabled={busy}
              onClick={() => run(() => api.post("/payroll/status", { ids: confirming.ids, status: confirming.status }), () => setConfirming(null))}
            >
              Confirm
            </button>
          </>
        }
      >
        <p className="mb-3 text-sm text-ink-600 dark:text-ink-300">{confirming?.text}</p>
        {confirming?.status === "FINALIZED" && incomplete > 0 && (
          <div className="mb-3">
            <Notice type="warning">
              {incomplete} payslip(s) have days with no attendance marked. Those days are
              not paid. If attendance changed since, choose Recalculate drafts first.
            </Notice>
          </div>
        )}
        <Notice>{actionError}</Notice>
      </Modal>
    </>
  );
}

function Salaries({ company }) {
  const { data, error, loading, reload } = useApi(`/payroll/salaries?${query({ company })}`);
  const rows = data?.salaries || [];
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const open = (row) => {
    setFormError("");
    setForm({
      row,
      basic: row.salary?.basic ?? "",
      hra: row.salary?.hra ?? 0,
      otherAllowances: row.salary?.otherAllowances ?? 0,
      professionalTax: row.salary?.professionalTax ?? 0,
      pfEnabled: row.salary?.pfEnabled ?? false,
      esiEnabled: row.salary?.esiEnabled ?? false,
    });
  };

  const submit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      setFormError("");
      await api.put(`/payroll/salaries/${form.row.employee}`, {
        ...Object.fromEntries(SALARY_FIELDS.map(([key]) => [key, Number(form[key])])),
        pfEnabled: form.pfEnabled,
        esiEnabled: form.esiEnabled,
      });
      setForm(null);
      await reload();
    } catch (err) {
      setFormError(errorMessage(err, "Could not save the salary."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Notice>{error}</Notice>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="table-head">
              {["Employee", "Basic", "HRA", "Other allowances", "Monthly gross", "PF / ESI"].map((h) => (
                <th key={h} className="p-4 font-medium">{h}</th>
              ))}
              <th className="p-4 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const s = row.salary;
              return (
                <tr key={row.employee} className="table-row">
                  <EmployeeCell row={row} />
                  {s ? (
                    <>
                      <td className="p-4">{inr(s.basic)}</td>
                      <td className="p-4">{inr(s.hra)}</td>
                      <td className="p-4">{inr(s.otherAllowances)}</td>
                      <td className="p-4 font-semibold text-ink-900 dark:text-white">{inr(s.basic + s.hra + s.otherAllowances)}</td>
                      <td className="p-4">{[s.pfEnabled && "PF", s.esiEnabled && "ESI"].filter(Boolean).join(", ") || "—"}</td>
                    </>
                  ) : (
                    <td colSpan={5} className="p-4 text-amber-700 dark:text-amber-300">Salary not set</td>
                  )}
                  <td className="p-4 text-right">
                    <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => open(row)}>{s ? "Edit" : "Set salary"}</button>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && !error && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-ink-400">{loading ? "Loading..." : "No approved employees yet."}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={`Salary — ${form?.row.employeeName || ""}`}
        footer={
          <>
            <button className="btn-outline" onClick={() => setForm(null)}>Cancel</button>
            <button className="btn-primary" type="submit" form="salary-form" disabled={saving}>Save salary</button>
          </>
        }
      >
        {form && (
          <form id="salary-form" onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {SALARY_FIELDS.map(([key, label]) => (
                <div key={key}>
                  <label className="label" htmlFor={`salary-${key}`}>{label}</label>
                  <input id={`salary-${key}`} type="number" min={key === "basic" ? 1 : 0} step="1" required className="input" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
                </div>
              ))}
            </div>
            {[["pfEnabled", "Deduct Provident Fund (PF)"], ["esiEnabled", "Deduct ESI"]].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-sm text-ink-700 dark:text-ink-200">
                <input type="checkbox" checked={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} />
                {label}
              </label>
            ))}
            <p className="text-xs text-ink-400">
              Payslips already finalized are not affected. Recalculate drafts to use the new salary.
            </p>
            <Notice>{formError}</Notice>
          </form>
        )}
      </Modal>
    </>
  );
}
