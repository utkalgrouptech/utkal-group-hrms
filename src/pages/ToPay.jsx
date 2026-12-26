import { useState } from "react";
import { Link } from "react-router-dom";
import MarkPaid, { MODES } from "../components/MarkPaid";
import CompanySelect from "../components/ui/CompanySelect";
import FormField from "../components/ui/FormField";
import Icon from "../components/ui/Icon";
import Notice from "../components/ui/Notice";
import PageHeader from "../components/ui/PageHeader";
import Pager from "../components/ui/Pager";
import Panel from "../components/ui/Panel";
import Person from "../components/ui/Person";
import Pill from "../components/ui/Pill";
import StatCard from "../components/ui/StatCard";
import Tabs from "../components/ui/Tabs";
import { isHQ as checkHQ, useAuth } from "../context/AuthContext";
import { companyName } from "../data/companies";
import useApi from "../hooks/useApi";
import { downloadFile } from "../utils/download";
import { formatDay, fullMonth, inr, plural, todayStr } from "../utils/format";
import { saveXlsx } from "../utils/xlsx";

const PAGE_SIZE = 25;
const purpose = (item) => (item.type === "SALARY" ? `Salary, ${fullMonth(item.month)}` : `Final settlement, left ${formatDay(item.lastWorkingDay)}`);
const hasBank = (item) => Boolean(item.bank?.accountNumber && item.bank?.ifsc);
const sum = (list) => list.reduce((total, item) => total + item.amount, 0);
const indianDay = (time) => new Date(time).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const matches = (item, term) =>
  [item.employeeName, item.employeeId, item.clientSite, companyName(item.company), item.bank?.accountNumber].some((text) =>
    String(text || "").toLowerCase().includes(term)
  );

function CopyButton({ text, label }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button type="button" className="btn-ghost !min-h-8 !px-1.5 !py-1" aria-label={label} title={copied ? "Copied" : "Copy"} onClick={copy}>
      <Icon name={copied ? "tick" : "copy"} size={15} />
    </button>
  );
}

// Finalized salaries and locked settlements that still have to be paid.
export default function ToPay() {
  const { user } = useAuth();
  const isHQ = checkHQ(user);
  const [company, setCompany] = useState("");
  const [tab, setTab] = useState("pay");
  const [show, setShow] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState(() => new Set());
  const [paying, setPaying] = useState(null); // the list being marked as paid
  const [success, setSuccess] = useState("");
  const [problem, setProblem] = useState("");
  const { data, error, loading, reload } = useApi(`/payroll/to-pay${company ? `?company=${company}` : ""}`);

  const all = data?.toPay || [];
  const toPay = all.filter((item) => item.amount > 0);
  const nothingDue = all.filter((item) => item.amount <= 0); // the person owes money, or it comes to zero
  const noBank = toPay.filter((item) => !hasBank(item));
  const paid = data?.paid || [];
  const term = search.trim().toLowerCase();
  const list = tab === "paid" ? paid : show === "NONE" ? nothingDue : toPay;
  const shown = list.filter(
    (item) => matches(item, term) && (tab === "paid" || !["SALARY", "SETTLEMENT", "NO_BANK"].includes(show) || (show === "NO_BANK" ? !hasBank(item) : item.type === show))
  );
  // Only what is on screen can be chosen, so nobody is paid by mistake.
  const picked = tab === "pay" ? shown.filter((item) => chosen.has(item._id)) : [];
  const allPicked = shown.length > 0 && picked.length === shown.length;

  const toggle = (id) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
  };
  const reset = (set) => (value) => {
    set(value);
    setPage(1);
  };

  const bankSheet = () => {
    const rows = picked.filter(hasBank);
    saveXlsx(
      [
        ["Employee ID", "Name", "Account holder", "Account number", "IFSC", "Bank", "Amount", "For", "Company", "Site"],
        ...rows.map((item) => [item.employeeId, item.employeeName, item.bank.accountHolder || item.employeeName, item.bank.accountNumber, item.bank.ifsc, item.bank.bankName, item.amount, purpose(item), companyName(item.company), item.clientSite]),
      ],
      `Bank sheet ${todayStr()}.xlsx`,
      "Bank sheet"
    );
    const left = picked.length - rows.length;
    setSuccess(`Bank sheet with ${plural(rows.length, "payment")} of ${inr(sum(rows))} downloaded.${left ? ` ${left} without a bank account left out.` : ""}`);
  };

  const pdf = async (item) => {
    try {
      setProblem("");
      await (item.type === "SALARY"
        ? downloadFile(`/payroll/${item._id}/pdf`, `Payslip ${item.employeeName} ${item.month}.pdf`)
        : downloadFile(`/exits/${item._id}/pdf`, `Final settlement ${item.employeeName}.pdf`));
    } catch (err) {
      setProblem(err.message);
    }
  };

  const pdfButton = (item) => (
    <button type="button" className="btn-ghost" aria-label={`PDF for ${item.employeeName}`} onClick={() => pdf(item)}>
      <Icon name="download" size={16} /> PDF
    </button>
  );

  return (
    <div className="space-y-5">
      <PageHeader title="Whom to Pay" subtitle="Salaries and final settlements that HQ has approved for payment.">
        <CompanySelect value={company} onChange={reset(setCompany)} />
        <Tabs value={tab} onChange={reset(setTab)} tabs={[["pay", "To pay"], ["paid", "Paid lately"]]} />
      </PageHeader>

      <Notice>{error || problem}</Notice>
      <Notice type="success">{success}</Notice>
      {data?.waiting > 0 && (
        <Notice type="warning">
          {plural(data.waiting, "payslip")} of earlier months {data.waiting === 1 ? "is" : "are"} still a draft and not in this list.{" "}
          {isHQ ? <Link className="font-medium underline" to="/payroll">Finalize in Payroll</Link> : "HQ has to finalize them first."}
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="To pay now" value={data && inr(sum(toPay))} note={plural(toPay.length, "payment")} icon="bank" />
        <StatCard label="Final settlements" value={data && toPay.filter((item) => item.type === "SETTLEMENT").length} note={inr(sum(toPay.filter((item) => item.type === "SETTLEMENT")))} icon="exit" />
        <StatCard label="Without bank details" value={data && noBank.length} note={noBank.length ? (isHQ ? "Add them in Payroll" : "Ask HQ to add them") : "Everyone has them"} tone={noBank.length ? "bad" : "good"} icon="alert" />
        <StatCard label="Paid lately" value={data && inr(sum(paid))} note="In the last 45 days" icon="check" />
      </div>

      <Panel
        flush
        title={tab === "paid" ? "Paid in the last 45 days" : "To pay"}
        subtitle={data && `${plural(shown.length, "payment")}, ${inr(sum(shown))}`}
        action={
          <div className="flex w-full flex-wrap items-end gap-2.5 sm:w-auto">
            <FormField label="Search" type="search" className="min-w-0 flex-1 sm:w-56" placeholder="Name, ID, site or account" value={search} onChange={(event) => reset(setSearch)(event.target.value)} />
            {tab === "pay" && (
              <FormField label="Show" className="w-[185px]" value={show} onChange={(event) => reset(setShow)(event.target.value)}>
                <option value="">Everything to pay</option>
                <option value="SALARY">Salaries</option>
                <option value="SETTLEMENT">Final settlements</option>
                <option value="NO_BANK">Without bank details</option>
                {nothingDue.length > 0 && <option value="NONE">Nothing to pay ({nothingDue.length})</option>}
              </FormField>
            )}
          </div>
        }
      >
        <div className="relative overflow-x-auto">
          <table className="table-cards w-full min-w-[900px] text-sm">
            <thead>
              <tr className="table-head">
                {tab === "pay" && (
                  <th className="w-12 py-3 pl-5">
                    <input type="checkbox" aria-label="Choose all" checked={allPicked} disabled={!shown.length} onChange={() => setChosen(allPicked ? new Set() : new Set(shown.map(({ _id }) => _id)))} />
                  </th>
                )}
                <th className={tab === "pay" ? "px-3 py-3" : "px-5 py-3"}>Employee</th>
                <th className="px-3 py-3">For</th>
                <th className="px-3 py-3">{tab === "paid" ? "Paid" : "Pay to"}</th>
                <th className="px-3 py-3 text-right">Amount</th>
                <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((item) => (
                <tr key={item._id} className="table-row tabular-nums">
                  {tab === "pay" && (
                    <td className="py-2.5 pl-5 max-sm:!w-auto">
                      <input type="checkbox" aria-label={`Choose ${item.employeeName}`} checked={chosen.has(item._id)} onChange={() => toggle(item._id)} />
                    </td>
                  )}
                  <td className={`py-2.5 ${tab === "pay" ? "px-3" : "px-5"}`}><Person name={item.employeeName} detail={`${item.employeeId} · ${item.clientSite}`} /></td>
                  <td className="px-3 py-2.5">
                    {item.type === "SALARY" ? "Salary" : "Final settlement"}
                    <p className="text-xs text-ink-500 dark:text-ink-300">{item.type === "SALARY" ? fullMonth(item.month) : `Left ${formatDay(item.lastWorkingDay)}`}</p>
                  </td>
                  <td className="px-3 py-2.5 max-sm:w-full">
                    {tab === "paid" ? (
                      <>
                        {formatDay(indianDay(item.paidAt))}
                        <p className="text-xs text-ink-500 dark:text-ink-300">{[MODES[item.paymentMode], item.paymentReference, item.paidBy?.name && `by ${item.paidBy.name}`].filter(Boolean).join(" · ")}</p>
                      </>
                    ) : hasBank(item) ? (
                      <>
                        <span className="flex items-center gap-1 text-ink-900 dark:text-white">
                          {item.bank.accountNumber}
                          <CopyButton text={item.bank.accountNumber} label={`Copy account number of ${item.employeeName}`} />
                        </span>
                        <p className="text-xs text-ink-500 dark:text-ink-300">{[item.bank.ifsc, item.bank.bankName, item.bank.accountHolder !== item.employeeName && item.bank.accountHolder].filter(Boolean).join(" · ")}</p>
                      </>
                    ) : (
                      <Pill tone="orange">No bank details</Pill>
                    )}
                  </td>
                  <td data-label="Amount" className="px-3 py-2.5 text-right font-semibold text-ink-900 dark:text-white">
                    {item.amount < 0 ? `Recover ${inr(-item.amount)}` : inr(item.amount)}
                  </td>
                  <td className="px-5 py-2.5 text-right">{pdfButton(item)}</td>
                </tr>
              ))}
              {!shown.length && !error && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-ink-500 dark:text-ink-300">
                    {loading && !data ? "Loading..." : list.length ? "Nothing matches." : tab === "paid" ? "Nothing was paid lately." : "Nobody has to be paid right now."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager page={page} limit={PAGE_SIZE} total={shown.length} onChange={setPage} />
        {tab === "pay" && shown.length > 0 && (
          <div className="sticky bottom-14 z-20 flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t border-ink-100 bg-white/95 px-5 py-3.5 backdrop-blur dark:border-ink-800 dark:bg-ink-900/95 lg:bottom-0">
            <p className="text-sm text-ink-600 dark:text-ink-300" role="status">
              {picked.length ? <><strong className="text-ink-900 dark:text-white">{inr(sum(picked))}</strong> for {plural(picked.length, "payment")}</> : "Choose the payments first."}
            </p>
            <div className="flex w-full gap-2 sm:w-auto">
              <button type="button" className="btn-outline flex-1 whitespace-nowrap" disabled={!picked.some(hasBank)} onClick={bankSheet}><Icon name="download" size={16} /> Bank sheet</button>
              <button type="button" className="btn-primary flex-1 whitespace-nowrap" disabled={!picked.length} onClick={() => { setSuccess(""); setPaying(picked); }}>Mark as paid</button>
            </div>
          </div>
        )}
      </Panel>

      {paying && (
        <MarkPaid
          items={paying}
          onClose={() => setPaying(null)}
          onDone={async (text) => {
            setPaying(null);
            setChosen(new Set());
            setSuccess(text);
            await reload();
          }}
        />
      )}
    </div>
  );
}
