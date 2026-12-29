import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../api/axios";
import ChartCard from "../components/charts/ChartCard";
import ColumnChart from "../components/charts/ColumnChart";
import RankedBars from "../components/charts/RankedBars";
import { shortRupees } from "../components/charts/chartTheme";
import MarkPaid, { MODES } from "../components/MarkPaid";
import PayAccounts from "../components/PayAccounts";
import PayrollExport from "../components/PayrollExport";
import PayrollSteps from "../components/PayrollSteps";
import CompanySelect from "../components/ui/CompanySelect";
import FormField from "../components/ui/FormField";
import Icon from "../components/ui/Icon";
import Modal from "../components/ui/Modal";
import Notice from "../components/ui/Notice";
import PageHeader from "../components/ui/PageHeader";
import Pager from "../components/ui/Pager";
import Panel from "../components/ui/Panel";
import Person from "../components/ui/Person";
import Pill from "../components/ui/Pill";
import StatCard from "../components/ui/StatCard";
import Tabs from "../components/ui/Tabs";
import { ROLES, isHQ as checkHQ, useAuth } from "../context/AuthContext";
import { companyName } from "../data/companies";
import useApi from "../hooks/useApi";
import useWhatsApp from "../hooks/useWhatsApp";
import { downloadFile } from "../utils/download";
import { currentMonth, errorMessage, fullMonth, inr, plural, shortMonth, topRows } from "../utils/format";

const PAGE_SIZE = 20;
const STATUSES = { DRAFT: ["Draft", "orange"], FINALIZED: ["Finalized", "blue"], PAID: ["Paid", "green"] };

const SALARY_FIELDS = [
  ["basic", "Basic (₹ per month)"],
  ["hra", "HRA (₹)"],
  ["otherAllowances", "Other allowances (₹)"],
];

const query = (values) =>
  new URLSearchParams(Object.entries(values).filter(([, value]) => value)).toString();

const signed = (value) => `${value < 0 ? "−" : "+"}${inr(Math.abs(value))}`;

// Worth a second look: the net pay moved by a tenth or more, and by over ₹1,000
const changedALot = (slip, change) =>
  Math.abs(change) >= 1000 && Math.abs(change) >= Math.abs(slip.netPay - change) * 0.1;

const matches = (row, search) =>
  [row.employeeName, row.employeeId, row.clientSite, companyName(row.company)].some((text) =>
    String(text || "").toLowerCase().includes(search.trim().toLowerCase())
  );

export default function Payroll() {
  const { user } = useAuth();
  const isHQ = checkHQ(user);
  const isAccounts = user.role === ROLES.ACCOUNTS;
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.get("tab") === "accounts" && user.role !== ROLES.HR ? "accounts" : "payslips");
  const [company, setCompany] = useState("");
  const [month, setMonth] = useState(currentMonth());

  return (
    <div className="space-y-5">
      <PageHeader title="Payroll" subtitle={isHQ ? "Make, check and pay the salaries of a month." : isAccounts ? "Finalized payslips and the sheets for bank, PF and ESI." : "Finalized payslips for your site."}>
        {user.role !== ROLES.HR && (
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[["payslips", "Payslips"], isHQ && ["salaries", "Salary setup"], ["accounts", "Bank, PF and ESI"]].filter(Boolean)}
          />
        )}
        {user.role !== ROLES.HR && <CompanySelect value={company} onChange={setCompany} />}
        {tab === "payslips" && (
          <FormField label="Month" type="month" max={currentMonth()} value={month} onChange={(event) => event.target.value && setMonth(event.target.value)} />
        )}
      </PageHeader>
      {tab === "payslips" && <Payslips key={`${month} ${company}`} month={month} company={company} isHQ={isHQ} isAccounts={isAccounts} />}
      {tab === "salaries" && <Salaries key={company} company={company} />}
      {tab === "accounts" && <PayAccounts key={company} company={company} canEdit={isHQ} />}
    </div>
  );
}

function Payslips({ month, company, isHQ, isAccounts }) {
  const { data, error, loading, reload } = useApi(`/payroll?${query({ month, company })}`);
  const { data: insights, error: insightsError, reload: reloadInsights } = useApi(
    isHQ ? `/insights/payroll?${query({ month, company })}` : null
  );
  const payslips = data?.payslips || [];
  // Salaries in a final settlement are paid from Exits & Settlement.
  const idsWith = (status) => payslips.filter((p) => p.status === status && !p.exit).map((p) => p._id);
  const drafts = idsWith("DRAFT");
  const finalized = idsWith("FINALIZED");
  const incomplete = payslips.filter((p) => p.status === "DRAFT" && p.unmarkedDays > 0).length;

  const [show, setShow] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState(null); // the payslip on screen, with what is typed
  const [confirming, setConfirming] = useState(null); // { ids, status, title, text }
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [paying, setPaying] = useState(null);
  const [actionError, setActionError] = useState("");
  const [result, setResult] = useState(null);

  const refresh = () => Promise.all([reload(), reloadInsights()]);
  const whatsapp = useWhatsApp(refresh);
  const message = (slip) => ({ type: "PAYSLIP", id: slip._id });
  const pdfOf = (slip) => ({ path: `/payroll/${slip._id}/pdf`, name: `Payslip-${slip.employeeId}-${slip.month}.pdf` });
  const ready = payslips.filter((slip) => slip.status !== "DRAFT");
  const unsent = ready.filter((slip) => !slip.messagedAt);

  const run = async (request, done = () => {}) => {
    try {
      setBusy(true);
      setActionError("");
      setResult(null);
      const response = await request();
      if (response) setResult(response.data);
      done();
      if (response) await refresh();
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

  const saveEdit = (event) => {
    event.preventDefault();
    run(
      () =>
        api.patch(`/payroll/${opened._id}`, {
          bonus: Number(opened.bonus),
          otherDeductions: Number(opened.otherDeductions),
          remarks: opened.remarks,
        }),
      () => setOpened(null)
    );
  };

  const generate = () => run(() => api.post("/payroll/generate", { month, company }));
  const changeOf = (slip) => insights?.changes[slip._id];
  const large = payslips.filter((slip) => changeOf(slip) !== undefined && changedALot(slip, changeOf(slip)));
  const shown = payslips.filter(
    (slip) => matches(slip, search) && (show === "ALL" || (show === "CHANGED" ? large.includes(slip) : show === "UNSENT" ? unsent.includes(slip) : slip.status === show))
  );

  const total = (key) => payslips.reduce((sum, slip) => sum + (slip[key] || 0), 0);
  const unpaid = total("unpaidLeaveDays") + total("absentDays") + total("unmarkedDays") + total("halfDays") / 2;
  const months = insights?.months || [];
  const before = months.at(-2)?.net;
  const difference = total("netPay") - (before || 0);
  const money = (insights?.money || []).filter((row) => row.value > 0);
  const companies = topRows(
    (insights?.companies || []).map((row) => ({ key: row.name, name: companyName(row.name), value: row.value })),
    6,
    "other companies"
  );
  const waiting = loading && !data;
  const undecided = [
    [insights?.undecided.overtime, "overtime entry", "overtime entries", "/overtime"],
    [insights?.undecided.deductions, "fine or deduction", "fines and deductions", "/deductions"],
    [insights?.undecided.leaves, "leave request", "leave requests", "/leaves"],
  ].filter(([count]) => count > 0);

  return (
    <>
      <Notice>{error || insightsError || (!opened && !confirming && actionError)}</Notice>
      <Notice type="success">{result?.message}</Notice>
      {result?.missingSalary?.length > 0 && (
        <Notice type="warning">
          Skipped because no salary is set (use the Salary setup tab): {result.missingSalary.join(", ")}
        </Notice>
      )}

      {isHQ && data && insights && (
        <PayrollSteps payslips={payslips} insights={insights}>
          {payslips.length > 0 && insights.withoutPayslip > 0 && (
            <button type="button" className="btn-primary" disabled={busy} onClick={generate}>
              {busy ? "Working..." : `Generate ${plural(insights.withoutPayslip, "missing payslip")}`}
            </button>
          )}
          {payslips.length > 0 && !insights.withoutPayslip && drafts.length + finalized.length > 0 && (
            <button type="button" className="btn-ghost" disabled={busy} onClick={generate}>
              {busy ? "Working..." : "Recalculate drafts"}
            </button>
          )}
          {payslips.length === 0 && (
            <button type="button" className="btn-primary" disabled={busy} onClick={generate}>
              {busy ? "Working..." : "Generate payslips"}
            </button>
          )}
          {drafts.length > 0 && (
            <button type="button" className="btn-primary" disabled={busy} onClick={() => confirm(drafts, "FINALIZED", `Finalize ${plural(drafts.length, "payslip")}?`, "Amounts are locked and Site HR can see them. You can reopen a payslip until it is marked as paid.")}>
              Finalize {drafts.length}
            </button>
          )}
          {finalized.length > 0 && (
            <button type="button" className={drafts.length ? "btn-soft" : "btn-primary"} disabled={busy} onClick={() => setPaying(payslips.filter((slip) => finalized.includes(slip._id)).map((slip) => ({ ...slip, type: "SALARY", amount: slip.netPay })))}>
              Mark {finalized.length} paid
            </button>
          )}
        </PayrollSteps>
      )}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          label="Net pay"
          value={data && shortRupees(total("netPay"))}
          note={before && payslips.length ? (difference ? `${difference > 0 ? "Up" : "Down"} ${inr(Math.abs(difference))}` : "Same as last month") : fullMonth(month)}
          spark={payslips.length ? months.map((row) => row.net).filter(Boolean) : undefined}
          icon="wallet"
        />
        <StatCard label="Earnings" value={data && shortRupees(total("grossEarnings"))} note="Before deductions" spark={payslips.length ? months.map((row) => row.gross).filter(Boolean) : undefined} icon="trend" />
        <StatCard
          label="Employees with payslip"
          value={data && payslips.length}
          note={insights ? (insights.withoutSalary ? `${insights.withoutSalary} ${insights.withoutSalary === 1 ? "has" : "have"} no salary set` : `Of ${insights.expected}`) : fullMonth(month)}
          tone={insights?.withoutSalary ? "warn" : undefined}
          icon="users"
        />
        <StatCard label="Unpaid days" value={data && unpaid} note="Absent, leave without pay or not marked" tone={unpaid ? "bad" : undefined} icon="alert" />
      </div>

      {isHQ && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <ChartCard
            title="Net pay by month"
            subtitle="All payslips of the month"
            columns={["Month", "Net pay"]}
            rows={months.some((row) => row.net) ? months.map((row) => [fullMonth(row.month), inr(row.net)]) : []}
            empty={insights ? "Payslips appear here once they are made." : "Loading..."}
          >
            <ColumnChart data={months} series={[["net", "Net pay"]]} labels formatX={shortMonth} formatTip={fullMonth} formatY={shortRupees} />
          </ChartCard>
          <ChartCard
            title="Where the money goes"
            subtitle={`${fullMonth(month)}. Orange is deducted.`}
            columns={["Part", "Amount"]}
            rows={money.map((row) => [row.name, inr(row.value)])}
            empty={insights ? "Nothing yet for this month." : "Loading..."}
          >
            <RankedBars rows={money.map((row) => ({ ...row, alert: row.deducted }))} format={shortRupees} />
          </ChartCard>
          <ChartCard
            title="Cost by company"
            subtitle={`Net pay, ${fullMonth(month)}`}
            columns={["Company", "Net pay"]}
            rows={(insights?.companies || []).map((row) => [companyName(row.name), inr(row.value)])}
            empty={insights ? "Nothing yet for this month." : "Loading..."}
          >
            <RankedBars rows={companies} format={shortRupees} />
          </ChartCard>
        </div>
      )}

      <Panel
        flush
        title={`Payslips, ${fullMonth(month)}`}
        subtitle={
          isHQ && large.length
            ? `${plural(large.length, "payslip")} changed a lot from last month. Please check ${large.length === 1 ? "it" : "them"}.`
            : `${plural(shown.length, "payslip")}${!isAccounts && ready.length ? (unsent.length ? `, ${unsent.length} not sent on WhatsApp yet` : ", all opened in WhatsApp") : ""}`
        }
        action={
          <div className="flex w-full flex-wrap items-end gap-2.5 sm:w-auto">
            <FormField label="Search" type="search" className="min-w-0 flex-1 sm:w-48" placeholder="Name, ID or site" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
            <FormField label="Show" className="w-[150px]" value={show} onChange={(event) => { setShow(event.target.value); setPage(1); }}>
              <option value="ALL">All</option>
              {isHQ && <option value="CHANGED">Changed a lot</option>}
              {isHQ && <option value="DRAFT">Drafts</option>}
              <option value="FINALIZED">Finalized</option>
              <option value="PAID">Paid</option>
              {!isAccounts && <option value="UNSENT">Not sent on WhatsApp</option>}
            </FormField>
            {(isHQ || isAccounts) && (
              <button type="button" className="btn-outline" onClick={() => setExporting(true)}>
                <Icon name="download" size={16} /> Bank and PF sheets
              </button>
            )}
          </div>
        }
      >
        <div className="relative overflow-x-auto">
          <table className="table-cards w-full min-w-[980px] text-sm">
            <thead>
              <tr className="table-head">
                <th className="px-5 py-3">Employee</th>
                <th className="px-3 py-3">Paid days</th>
                <th className="px-3 py-3 text-right">Earnings</th>
                <th className="px-3 py-3 text-right">Deductions</th>
                <th className="px-3 py-3 text-right">Net pay</th>
                {isHQ && <th className="px-3 py-3 text-right sm:max-[1399px]:hidden">From {insights ? shortMonth(insights.previousMonth) : "last month"}</th>}
                <th className="px-3 py-3">Status</th>
                <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((slip) => {
                const change = changeOf(slip);
                const [label, tone] = STATUSES[slip.status];
                return (
                  <tr key={slip._id} className="table-row tabular-nums">
                    <td className="px-5 py-2.5">
                      <Person name={slip.employeeName} detail={isHQ ? `${slip.employeeId} · ${slip.clientSite}` : slip.employeeId} />
                    </td>
                    <td data-label="Paid days" className="whitespace-nowrap px-3 py-2.5">
                      {slip.paidDays} of {slip.daysInMonth}
                      {slip.unmarkedDays > 0 && <p className="text-xs text-[#9A4300] dark:text-amber-300">{slip.unmarkedDays} not marked</p>}
                    </td>
                    <td data-label="Earnings" className="px-3 py-2.5 text-right">
                      {inr(slip.grossEarnings)}
                      {slip.overtimePay > 0 && <p className="whitespace-nowrap text-xs text-ink-500 dark:text-ink-300">Overtime {inr(slip.overtimePay)}</p>}
                    </td>
                    <td data-label="Deductions" className="px-3 py-2.5 text-right">
                      {inr(slip.totalDeductions)}
                      {slip.fines + slip.recoveries > 0 && <p className="whitespace-nowrap text-xs text-ink-500 dark:text-ink-300">Recovered {inr(slip.fines + slip.recoveries)}</p>}
                    </td>
                    <td data-label="Net pay" className={`px-3 py-2.5 text-right font-semibold ${slip.netPay < 0 ? "text-red-700 dark:text-red-300" : "text-ink-900 dark:text-white"}`}>{inr(slip.netPay)}</td>
                    {isHQ && (
                      <td data-label="Change" className="px-3 py-2.5 text-right sm:max-[1399px]:hidden">
                        {change === undefined ? (
                          <span className="text-xs text-ink-500 dark:text-ink-300">New</span>
                        ) : change === 0 ? (
                          <span className="text-xs text-ink-500 dark:text-ink-300">Same</span>
                        ) : (
                          <Pill tone={changedALot(slip, change) ? "orange" : "gray"}>{signed(change)}</Pill>
                        )}
                      </td>
                    )}
                    <td className="px-3 py-2.5">
                      <Pill tone={tone}>{label}</Pill>
                      {slip.exit && <p className="mt-0.5 text-xs text-ink-500 dark:text-ink-300">Final settlement</p>}
                    </td>
                    <td className="row-actions px-5 py-2.5">
                      <div className="flex items-center justify-end gap-2">
                        {!isAccounts && slip.status !== "DRAFT" && (
                          <button
                            type="button"
                            className={slip.messagedAt ? "btn-ghost !px-2.5" : "btn-soft !px-2.5"}
                            disabled={whatsapp.busy}
                            aria-label={`Send payslip of ${slip.employeeName} on WhatsApp${slip.messagedAt ? " again" : ""}`}
                            title={slip.messagedAt ? "WhatsApp was opened for this payslip before" : "Opens WhatsApp with the payslip"}
                            onClick={() => whatsapp.send(message(slip))}
                          >
                            <Icon name={slip.messagedAt ? "tick" : "chat"} size={16} /> {slip.messagedAt ? "Send again" : "WhatsApp"}
                          </button>
                        )}
                        <button type="button" className="btn-soft" aria-label={`Open payslip of ${slip.employeeName}`} onClick={() => { setActionError(""); setOpened({ ...slip }); }}>
                          Open
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {shown.length === 0 && !error && (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-ink-500 dark:text-ink-300">
                    {waiting ? "Loading..." : payslips.length ? "No payslips match." : isHQ ? "No payslips for this month yet." : "No finalized payslips for this month."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager page={page} limit={PAGE_SIZE} total={shown.length} onChange={setPage} />
      </Panel>

      {exporting && (
        <PayrollExport
          month={month}
          company={company}
          onClose={() => {
            setExporting(false);
            refresh(); // the Bank sheet step
          }}
        />
      )}

      {opened && (
        <PayslipDialog
          slip={opened}
          canEdit={isHQ && opened.status === "DRAFT"}
          busy={busy}
          error={actionError}
          onEdit={setOpened}
          onSave={saveEdit}
          onClose={() => setOpened(null)}
          onReopen={
            isHQ && opened.status === "FINALIZED" && !opened.exit
              ? () => {
                  setOpened(null);
                  confirm([opened._id], "DRAFT", "Reopen this payslip?", "It goes back to draft so it can be changed.");
                }
              : null
          }
          onDownload={() => run(() => downloadFile(pdfOf(opened).path, pdfOf(opened).name))}
          onSendFile={!isAccounts && opened.status !== "DRAFT" ? () => whatsapp.send(message(opened), pdfOf(opened)) : null}
        />
      )}

      {whatsapp.dialog}
      {paying && (
        <MarkPaid
          items={paying}
          onClose={() => setPaying(null)}
          onDone={async (text) => {
            setPaying(null);
            setResult({ message: text });
            await refresh();
          }}
        />
      )}

      <Modal
        open={!!confirming}
        onClose={() => setConfirming(null)}
        title={confirming?.title}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setConfirming(null)}>Cancel</button>
            <button
              type="button"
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
        {confirming?.status === "FINALIZED" && insights && !insights.monthFinished && (
          <div className="mb-3">
            <Notice type="warning">This month is not over yet. Attendance for its last days cannot be entered once the payslip is final.</Notice>
          </div>
        )}
        {confirming?.status === "FINALIZED" && undecided.length > 0 && (
          <div className="mb-3">
            <Notice type="warning">
              Waiting for a decision: {undecided.map(([count, one, many, to], index) => (
                <span key={to}>{index > 0 && ", "}<Link className="underline" to={to}>{plural(count, one, many)}</Link></span>
              ))}. Decide them first, then choose Recalculate drafts, or they are left out of these payslips.
            </Notice>
          </div>
        )}
        {confirming?.status === "FINALIZED" && incomplete > 0 && (
          <div className="mb-3">
            <Notice type="warning">
              {plural(incomplete, "payslip")} {incomplete === 1 ? "has" : "have"} days with no attendance marked. Those days are
              not paid. If attendance changed since, choose Recalculate drafts first.
            </Notice>
          </div>
        )}
        <Notice>{actionError}</Notice>
      </Modal>
    </>
  );
}

function PayslipDialog({ slip, canEdit, busy, error, onEdit, onSave, onClose, onReopen, onDownload, onSendFile }) {
  const parts = [
    ["Earnings", "grossEarnings", [["basic", "Basic"], ["hra", "HRA"], ["otherAllowances", "Other allowances"], slip.overtimePay > 0 && ["overtimePay", `Overtime (${slip.overtimeHours} h)`], ["bonus", "Bonus"]]],
    ["Deductions", "totalDeductions", [["pf", "PF"], ["esi", "ESI"], slip.professionalTax > 0 && ["professionalTax", "Professional Tax"], ...(slip.deductionItems || []).map((item, index) => [`item${index}`, item.label, item.amount]), ["otherDeductions", "Other deductions"]]],
  ];
  // What is typed below is not in the totals until it is saved
  const [saved] = useState(slip);
  const days = [
    ["Present", slip.presentDays], ["Half days", slip.halfDays], ["Weekly off", slip.weeklyOffs], ["Paid leave", slip.paidLeaveDays],
    ["Leave Without Pay", slip.unpaidLeaveDays], ["Absent", slip.absentDays], ["Not marked", slip.unmarkedDays],
  ].filter(([, count]) => count > 0);

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={`Payslip, ${fullMonth(slip.month)}`}
      subtitle={`${slip.employeeName} · ${slip.employeeId} · ${STATUSES[slip.status][0]}`}
      footer={
        <>
          <button type="button" className="btn-outline" disabled={busy} onClick={onDownload}>
            <Icon name="download" size={16} /> PDF
          </button>
          {onSendFile && (
            <button type="button" className="btn-good" onClick={onSendFile}>
              <Icon name="chat" size={16} /> Send PDF file
            </button>
          )}
          {onReopen && <button type="button" className="btn-outline" onClick={onReopen}>Reopen</button>}
          {canEdit && <button type="submit" form="payslip-form" className="btn-primary" disabled={busy}>Save</button>}
        </>
      }
    >
      <div className="space-y-5 text-sm">
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl bg-brand-50 px-5 py-4 dark:bg-ink-800">
          <div>
            <p className="text-[13px] text-ink-600 dark:text-ink-300">Net pay</p>
            <p className="font-display text-2xl font-bold text-brand-700 dark:text-white">{inr(saved.netPay)}</p>
          </div>
          <p className="text-ink-600 dark:text-ink-200">Paid for {slip.paidDays} of {slip.daysInMonth} days</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {parts.map(([title, total, rows]) => (
            <dl key={title} className="space-y-1.5">
              <dt className="card-title !text-sm">{title}</dt>
              {[...rows.filter(Boolean), [total, "Total"]].map(([key, label, amount]) => (
                <div key={key} className={`flex justify-between gap-3 ${key === total ? "border-t border-ink-100 pt-1.5 font-semibold text-ink-900 dark:border-ink-800 dark:text-white" : "text-ink-600 dark:text-ink-200"}`}>
                  <span>{label}</span>
                  <dd className="shrink-0 tabular-nums">{inr(amount ?? saved[key])}</dd>
                </div>
              ))}
            </dl>
          ))}
        </div>
        <p className="text-[13px] text-ink-600 dark:text-ink-300">
          {days.map(([label, count]) => `${label} ${count}`).join(" · ") || "No attendance in this month."}
        </p>
        {slip.status === "PAID" && (slip.paymentMode || slip.paymentReference) && (
          <p className="text-[13px] text-ink-600 dark:text-ink-300">Paid: {[MODES[slip.paymentMode], slip.paymentReference].filter(Boolean).join(" · ")}</p>
        )}
        {canEdit ? (
          <form id="payslip-form" onSubmit={onSave} className="space-y-4 border-t border-ink-100 pt-5 dark:border-ink-800">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Bonus (₹)" type="number" min="0" step="1" required value={slip.bonus} onChange={(event) => onEdit({ ...slip, bonus: event.target.value })} />
              <FormField label="Other deductions (₹)" hint="Fines and advances come from Fines & Deductions" type="number" min="0" step="1" required value={slip.otherDeductions} onChange={(event) => onEdit({ ...slip, otherDeductions: event.target.value })} />
            </div>
            <FormField label="Remarks (shown on the payslip)" maxLength={500} value={slip.remarks} onChange={(event) => onEdit({ ...slip, remarks: event.target.value })} />
          </form>
        ) : (
          slip.remarks && <p className="text-ink-700 dark:text-ink-200">Remarks: {slip.remarks}</p>
        )}
        <Notice>{error}</Notice>
      </div>
    </Modal>
  );
}

function Salaries({ company }) {
  const { data, error, loading, reload } = useApi(`/payroll/salaries?${query({ company })}`);
  const rows = data?.salaries || [];
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // People without a salary come first: they get no payslip
  const shown = rows
    .filter((row) => matches(row, search))
    .sort((a, b) => Boolean(a.salary) - Boolean(b.salary));
  const missing = rows.filter((row) => !row.salary).length;

  const open = (row) => {
    setFormError("");
    setForm({
      row,
      basic: row.salary?.basic ?? "",
      hra: row.salary?.hra ?? 0,
      otherAllowances: row.salary?.otherAllowances ?? 0,
      professionalTax: row.salary?.professionalTax || "",
      taxEnabled: row.salary?.professionalTax > 0,
      pfEnabled: row.salary?.pfEnabled ?? false,
      esiEnabled: row.salary?.esiEnabled ?? false,
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    try {
      setSaving(true);
      setFormError("");
      await api.put(`/payroll/salaries/${form.row.employee}`, {
        ...Object.fromEntries(SALARY_FIELDS.map(([key]) => [key, Number(form[key])])),
        professionalTax: form.taxEnabled ? Number(form.professionalTax) : 0,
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
      <Panel
        flush
        title="Monthly salaries"
        subtitle={data && (missing ? `${missing} of ${plural(rows.length, "person", "people")} ${missing === 1 ? "has" : "have"} no salary set` : `All ${rows.length} people have a salary`)}
        action={<FormField label="Search" type="search" className="w-full sm:w-64" placeholder="Name, ID or site" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />}
      >
        <div className="relative overflow-x-auto">
          <table className="table-cards w-full min-w-[860px] text-sm">
            <thead>
              <tr className="table-head">
                <th className="px-5 py-3">Employee</th>
                <th className="px-3 py-3 text-right">Basic</th>
                <th className="px-3 py-3 text-right">HRA</th>
                <th className="px-3 py-3 text-right">Other allowances</th>
                <th className="px-3 py-3 text-right">Monthly gross</th>
                <th className="px-3 py-3">Deducts</th>
                <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((row) => {
                const s = row.salary;
                return (
                  <tr key={row.employee} className="table-row tabular-nums">
                    <td className="px-5 py-2.5"><Person name={row.employeeName} detail={`${row.employeeId} · ${row.clientSite}`} /></td>
                    {s ? (
                      <>
                        <td data-label="Basic" className="px-3 py-2.5 text-right">{inr(s.basic)}</td>
                        <td data-label="HRA" className="px-3 py-2.5 text-right">{inr(s.hra)}</td>
                        <td data-label="Other" className="px-3 py-2.5 text-right">{inr(s.otherAllowances)}</td>
                        <td data-label="Gross" className="px-3 py-2.5 text-right font-semibold text-ink-900 dark:text-white">{inr(s.basic + s.hra + s.otherAllowances)}</td>
                        <td data-label="Deducts" className="px-3 py-2.5">{[s.pfEnabled && "PF", s.esiEnabled && "ESI", s.professionalTax > 0 && "Professional Tax"].filter(Boolean).join(", ") || "—"}</td>
                      </>
                    ) : (
                      <td colSpan={5} className="px-3 py-2.5"><Pill tone="orange">Salary not set</Pill></td>
                    )}
                    <td className="px-5 py-2.5 text-right">
                      <button type="button" className="btn-soft" aria-label={`${s ? "Edit" : "Set"} salary of ${row.employeeName}`} onClick={() => open(row)}>{s ? "Edit" : "Set salary"}</button>
                    </td>
                  </tr>
                );
              })}
              {shown.length === 0 && !error && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-ink-500 dark:text-ink-300">{loading ? "Loading..." : rows.length ? "Nobody matches." : "No approved employees yet."}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager page={page} limit={PAGE_SIZE} total={shown.length} onChange={setPage} />
      </Panel>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title="Monthly salary"
        subtitle={form && `${form.row.employeeName} · ${form.row.employeeId}`}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setForm(null)}>Cancel</button>
            <button className="btn-primary" type="submit" form="salary-form" disabled={saving}>Save salary</button>
          </>
        }
      >
        {form && (
          <form id="salary-form" onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SALARY_FIELDS.map(([key, label]) => (
                <FormField key={key} label={label} type="number" min={key === "basic" ? 1 : 0} step="1" required value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
              ))}
            </div>
            {[["pfEnabled", "Deduct Provident Fund (PF)"], ["esiEnabled", "Deduct ESI"], ["taxEnabled", "Deduct Professional Tax"]].map(([key, label]) => (
              <label key={key} className="flex min-h-10 items-center gap-2.5 text-sm text-ink-700 dark:text-ink-200">
                <input type="checkbox" checked={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.checked })} />
                {label}
              </label>
            ))}
            {form.taxEnabled && (
              <FormField label="Professional Tax (₹ per month)" type="number" min="1" step="1" required value={form.professionalTax} onChange={(event) => setForm({ ...form, professionalTax: event.target.value })} />
            )}
            <p className="text-xs text-ink-500 dark:text-ink-300">
              Payslips already finalized are not affected. Recalculate drafts to use the new salary.
            </p>
            <Notice>{formError}</Notice>
          </form>
        )}
      </Modal>
    </>
  );
}
