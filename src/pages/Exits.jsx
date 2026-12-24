import { useCallback, useEffect, useState } from "react";
import api from "../api/axios";
import { EXIT_TYPES } from "../components/employees/EmploymentChanges";
import Badge from "../components/ui/Badge";
import CompanySelect from "../components/ui/CompanySelect";
import FormField from "../components/ui/FormField";
import Icon from "../components/ui/Icon";
import Modal from "../components/ui/Modal";
import Notice from "../components/ui/Notice";
import PageHeader from "../components/ui/PageHeader";
import useApi from "../hooks/useApi";
import { companyName } from "../data/companies";
import { downloadFile } from "../utils/download";
import { errorMessage, formatDay, inr, todayStr } from "../utils/format";

const CLEARANCE = {
  assetsReturned: "Uniform, PPE and other assets returned",
  idCardReturned: "ID card returned",
  siteHandover: "Work handed over and site cleared",
  duesChecked: "Advances and other dues checked",
};
const PAYMENTS = {
  leaveEncashment: "Leave encashment",
  gratuity: "Gratuity",
  bonus: "Bonus",
  otherPayment: "Other payment",
};
const RECOVERIES = {
  noticeRecovery: "Notice period",
  advanceRecovery: "Advance or loan",
  assetRecovery: "Uniform and assets",
  otherRecovery: "Other recovery",
};
const AMOUNTS = Object.keys({ ...PAYMENTS, ...RECOVERIES });

const statusLabel = (exit) =>
  exit.status === "OPEN"
    ? exit.lastWorkingDay >= todayStr()
      ? "Leaving"
      : "Settlement due"
    : { SETTLED: "Settled", PAID: "Paid", CANCELLED: "Cancelled" }[exit.status];

const monthLabel = (month) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

export default function Exits() {
  const [status, setStatus] = useState("");
  const [company, setCompany] = useState("");
  const query = new URLSearchParams(
    Object.entries({ status, company }).filter(([, value]) => value)
  ).toString();
  const { data, error, loading, reload } = useApi(`/exits?${query}`);
  const [openId, setOpenId] = useState("");
  const exits = data?.exits || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Exits & Settlement"
        subtitle="People who are leaving, their clearance and final settlement."
      >
        <select className="input max-w-[180px]" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All exits</option>
          <option value="OPEN">In progress</option>
          <option value="SETTLED">Settled</option>
          <option value="PAID">Paid</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <CompanySelect value={company} onChange={setCompany} />
      </PageHeader>

      <p className="text-sm text-ink-600 dark:text-ink-300">
        To add someone, open their record in All Employees and choose Record exit.
      </p>
      <Notice>{error}</Notice>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="table-head">
              {["Employee", "Leaving", "Last working day", "Net settlement", "Status"].map((title) => (
                <th key={title} className="p-4 font-medium">{title}</th>
              ))}
              <th className="p-4 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {exits.map((exit) => (
              <tr key={exit._id} className="table-row">
                <td className="p-4">
                  <p className="font-medium text-ink-800 dark:text-ink-100">{exit.employeeName}</p>
                  <p className="text-xs text-ink-400">
                    {exit.employeeId} · {companyName(exit.company)} · {exit.clientSite}
                  </p>
                </td>
                <td className="max-w-[240px] p-4">
                  {EXIT_TYPES[exit.type]}
                  <p className="truncate text-xs text-ink-400" title={exit.reason}>{exit.reason}</p>
                </td>
                <td className="p-4">{formatDay(exit.lastWorkingDay)}</td>
                <td className="p-4 font-semibold text-ink-900 dark:text-white">
                  {["SETTLED", "PAID"].includes(exit.status) ? inr(exit.netAmount) : "—"}
                </td>
                <td className="p-4"><Badge status={statusLabel(exit)} /></td>
                <td className="p-4 text-right">
                  {exit.status !== "CANCELLED" && (
                    <button className="btn-outline !px-3 !py-1.5 text-xs" aria-label={`Open settlement of ${exit.employeeName}`} onClick={() => setOpenId(exit._id)}>
                      Open
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {exits.length === 0 && !error && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-ink-400">
                  {loading ? "Loading..." : "No exits recorded."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {openId && (
        <Settlement
          id={openId}
          onChanged={reload}
          onClose={() => setOpenId("")}
        />
      )}
    </div>
  );
}

const toForm = (exit) => ({
  ...Object.fromEntries(AMOUNTS.map((key) => [key, String(exit[key] || 0)])),
  clearance: { ...exit.clearance },
  remarks: exit.remarks || "",
});

function Settlement({ id, onChanged, onClose }) {
  const [state, setState] = useState(null); // { exit, facts }
  const [form, setForm] = useState(null);
  const [asking, setAsking] = useState(null); // { status, text, button }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const show = useCallback(({ exit, facts }) => {
    setState({ exit, facts });
    setForm(toForm(exit));
  }, []);

  useEffect(() => {
    api
      .get(`/exits/${id}`)
      .then(({ data }) => show(data))
      .catch((err) => setError(errorMessage(err, "Could not open this settlement.")));
  }, [id, show]);

  const run = async (work) => {
    try {
      setBusy(true);
      setError("");
      setMessage("");
      await work();
    } catch (err) {
      setError(errorMessage(err, err.response ? "Could not save. Please try again." : err.message));
    } finally {
      setBusy(false);
      setAsking(null);
    }
  };

  const save = async () => {
    const { data } = await api.patch(`/exits/${id}`, {
      ...Object.fromEntries(AMOUNTS.map((key) => [key, Number(form[key] || 0)])),
      clearance: form.clearance,
      remarks: form.remarks,
    });
    show(data);
    return data;
  };

  // What is typed is saved first, so the locked amounts are the ones on screen.
  const move = (status) =>
    run(async () => {
      if (status === "SETTLED") await save();
      const { data } = await api.post(`/exits/${id}/status`, { status });
      await onChanged();
      if (status === "CANCELLED") return onClose();
      show(data);
      setMessage(data.message);
    });

  const { exit, facts } = state || {};
  const open = exit?.status === "OPEN";
  const sum = (keys) => Object.keys(keys).reduce((total, key) => total + Number(form?.[key] || 0), 0);
  const salary = facts ? facts.salaries.reduce((total, slip) => total + slip.netPay, 0) : 0;
  const net = form ? salary + sum(PAYMENTS) - sum(RECOVERIES) : 0;

  const amountField = (key, label, hint) => (
    <FormField key={key} label={`${label} (₹)`} type="number" min="0" step="1" disabled={!open} hint={hint} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
  );

  return (
    <Modal
      open
      wide="extra"
      title="Final settlement"
      subtitle={exit && `${exit.employeeName} · ${exit.employeeId} · ${statusLabel(exit)}`}
      onClose={onClose}
      footer={
        exit && (
          <div className="flex w-full flex-wrap items-center justify-end gap-3">
            {error ? (
              <p role="alert" className="mr-auto text-sm text-red-600 dark:text-red-400">{error}</p>
            ) : (
              message && <p role="status" className="mr-auto text-sm text-green-700 dark:text-green-300">{message}</p>
            )}
            {asking ? (
              <>
                <p className="mr-auto text-sm text-ink-700 dark:text-ink-200">{asking.text}</p>
                <button className="btn-outline" onClick={() => setAsking(null)}>Go back</button>
                <button className="btn-primary" disabled={busy} onClick={() => move(asking.status)}>{asking.button}</button>
              </>
            ) : (
              <>
                <button className="btn-outline" disabled={busy} onClick={() => run(async () => { if (open) await save(); await downloadFile(`/exits/${id}/pdf`, `Final settlement ${exit.employeeName} ${exit.employeeId}.pdf`); })}>
                  <Icon name="download" size={16} /> PDF
                </button>
                {open && (
                  <>
                    <button className="btn-ghost !text-red-600 dark:!text-red-400" disabled={busy} onClick={() => setAsking({ status: "CANCELLED", text: "Cancel this exit? The employee goes back to active.", button: "Cancel exit" })}>Cancel exit</button>
                    <button className="btn-outline" disabled={busy} onClick={() => run(async () => { setMessage((await save()).message); })}>Save</button>
                    <button className="btn-primary" disabled={busy} onClick={() => setAsking({ status: "SETTLED", text: "Lock these amounts? You can reopen until it is paid.", button: "Lock settlement" })}>Lock settlement</button>
                  </>
                )}
                {exit.status === "SETTLED" && (
                  <>
                    <button className="btn-outline" disabled={busy} onClick={() => move("OPEN")}>Reopen</button>
                    <button className="btn-primary" disabled={busy} onClick={() => setAsking({ status: "PAID", text: "This only records the payment. It sends no money and cannot be undone.", button: "Mark as paid" })}>Mark as paid</button>
                  </>
                )}
              </>
            )}
          </div>
        )
      }
    >
      {!exit ? (
        error ? <Notice>{error}</Notice> : <p className="py-10 text-center text-sm text-ink-500">Loading...</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <div className="space-y-6">
            {open && facts.draftMonths.length > 0 && (
              <Notice type="warning">
                Finalize the payslip for {facts.draftMonths.map(monthLabel).join(", ")} in Payroll first.
              </Notice>
            )}
            {open && facts.lastPayslipMissing && (
              <Notice type="warning">
                There is no payslip for {monthLabel(facts.lastMonth)} yet, so that salary is not
                included. Generate it in Payroll if it is due.
              </Notice>
            )}

            <section>
              <h4 className="card-title mb-3 !text-sm">Clearance</h4>
              <div className="grid gap-2 sm:grid-cols-2">
                {Object.entries(CLEARANCE).map(([key, label]) => (
                  <label key={key} className="flex items-start gap-2 text-sm text-ink-700 dark:text-ink-200">
                    <input type="checkbox" className="mt-0.5" disabled={!open} checked={form.clearance[key]} onChange={(e) => setForm({ ...form, clearance: { ...form.clearance, [key]: e.target.checked } })} />
                    {label}
                  </label>
                ))}
              </div>
            </section>

            <section>
              <h4 className="card-title mb-3 !text-sm">Payable</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                {amountField("leaveEncashment", PAYMENTS.leaveEncashment, `Unused paid leave: ${facts.unusedLeave} day${facts.unusedLeave === 1 ? "" : "s"}`)}
                {amountField("gratuity", PAYMENTS.gratuity, facts.gratuityGuide ? `Usual sum for ${facts.service.rounded} years: ${inr(facts.gratuityGuide)}. Confirm with your accountant.` : "Usually due after 5 years of service")}
                {amountField("bonus", PAYMENTS.bonus)}
                {amountField("otherPayment", PAYMENTS.otherPayment)}
              </div>
            </section>

            <section>
              <h4 className="card-title mb-3 !text-sm">Recovery</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                {Object.entries(RECOVERIES).map(([key, label]) => amountField(key, label))}
              </div>
            </section>

            <FormField label="Remarks (shown on the PDF)" maxLength={500} disabled={!open} value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
          </div>

          <aside className="h-fit space-y-4 rounded-xl bg-brand-50 p-5 text-sm dark:bg-brand-950 lg:sticky lg:top-0">
            <div>
              <p className="text-xs text-ink-500 dark:text-ink-300">{net < 0 ? "Recover from employee" : "Net amount payable"}</p>
              <p className="mt-1 font-display text-3xl font-bold text-brand-700 dark:text-white">{inr(Math.abs(net))}</p>
            </div>
            <dl className="space-y-2 border-t border-brand-200 pt-4 dark:border-ink-700">
              {[
                ...facts.salaries.map((slip) => [`Salary, ${monthLabel(slip.month)}`, slip.netPay]),
                ["Other payments", sum(PAYMENTS)],
                ["Recovery", -sum(RECOVERIES)],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-ink-600 dark:text-ink-300">{label}</dt>
                  <dd className="font-medium tabular-nums text-ink-900 dark:text-white">{value < 0 ? `− ${inr(-value)}` : inr(value)}</dd>
                </div>
              ))}
            </dl>
            <dl className="space-y-2 border-t border-brand-200 pt-4 dark:border-ink-700">
              {[
                ["Joined", formatDay(exit.joinedOn)],
                ["Last working day", formatDay(exit.lastWorkingDay)],
                ["Service", `${facts.service.years} years ${facts.service.months} months`],
                ["Basic salary", facts.basic ? inr(facts.basic) : "Not set"],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-ink-600 dark:text-ink-300">{label}</dt>
                  <dd className="text-right font-medium text-ink-900 dark:text-white">{value}</dd>
                </div>
              ))}
            </dl>
          </aside>
        </div>
      )}
    </Modal>
  );
}
