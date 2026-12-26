import { useState } from "react";
import api from "../api/axios";
import ChartCard from "../components/charts/ChartCard";
import RankedBars from "../components/charts/RankedBars";
import { shortRupees } from "../components/charts/chartTheme";
import DeductionForm from "../components/DeductionForm";
import ActionMenu from "../components/ui/ActionMenu";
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
import ProgressBar from "../components/ui/ProgressBar";
import StatCard from "../components/ui/StatCard";
import { ROLES, isHQ as checkHQ, useAuth } from "../context/AuthContext";
import { companyName } from "../data/companies";
import useApi from "../hooks/useApi";
import useWhatsApp from "../hooks/useWhatsApp";
import { errorMessage, formatDay, fullMonth, inr, plural, todayStr, topRows } from "../utils/format";
import { saveXlsx } from "../utils/xlsx";

const PAGE_SIZE = 20;
const STATES = {
  PENDING: ["Waiting", "orange"],
  RUNNING: ["To recover", "blue"],
  DONE: ["Recovered", "green"],
  CLOSED: ["Settled at exit", "green"],
  REJECTED: ["Rejected", "red"],
  CANCELLED: ["Stopped", "gray"],
};
// An approved one is running until everything is taken.
const stateOf = (item) => (item.status === "APPROVED" ? (item.balance > 0 ? "RUNNING" : "DONE") : item.status);

const totals = (list, name) =>
  Object.values(
    list.reduce((all, item) => {
      const [key, label] = name(item);
      all[key] ??= { key, name: label, value: 0 };
      all[key].value += item.balance;
      return all;
    }, {})
  ).sort((a, b) => b.value - a.value);

export default function Deductions() {
  const { user } = useAuth();
  const isHQ = checkHQ(user);
  const canEnter = user.role !== ROLES.ACCOUNTS;
  const [company, setCompany] = useState("");
  const [state, setState] = useState("");
  const [kind, setKind] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(`/deductions${company ? `?company=${company}` : ""}`);
  const whatsapp = useWhatsApp(reload);
  const list = data?.deductions || [];
  const kinds = data?.kinds || {};

  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState(null); // { item, action: "APPROVED" | "REJECTED" | "CANCEL", remarks }
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [success, setSuccess] = useState("");

  const running = list.filter((item) => stateOf(item) === "RUNNING");
  const waiting = list.filter((item) => item.status === "PENDING");
  const year = todayStr().slice(0, 4);
  const fines = list.filter((item) => item.kind === "FINE" && ["APPROVED", "CLOSED"].includes(item.status) && item.date.startsWith(year));
  const sum = (items, key) => items.reduce((total, item) => total + item[key], 0);

  const term = search.trim().toLowerCase();
  const shown = list
    .filter((item) => (!state || stateOf(item) === state) && (!kind || item.kind === kind) && [item.employeeName, item.employeeId, item.clientSite, item.reason].some((text) => String(text || "").toLowerCase().includes(term)))
    .sort((a, b) => (b.status === "PENDING") - (a.status === "PENDING"));
  const byKind = totals(running, (item) => [item.kind, kinds[item.kind]]);
  const byPerson = totals(running, (item) => [item.employee, item.employeeName]);

  const finish = async (text) => {
    setAdding(false);
    setAsking(null);
    setSuccess(text);
    await reload();
  };
  const ask = (item, action) => {
    setSuccess("");
    setDialogError("");
    setAsking({ item, action, remarks: "" });
  };
  const decide = async (event) => {
    event.preventDefault();
    const { item, action, remarks } = asking;
    try {
      setBusy(true);
      setDialogError("");
      const { data: reply } =
        action === "CANCEL"
          ? await api.patch(`/deductions/${item._id}/cancel`)
          : await api.patch(`/deductions/${item._id}/review`, { status: action, remarks });
      await finish(reply.message);
    } catch (err) {
      setDialogError(errorMessage(err, "Could not save. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const exportList = () =>
    saveXlsx(
      [
        ["Employee ID", "Name", "Company", "Site", "For", "Reason", "Date", "Amount", "Months", "From salary of", "Recovered", "Still to recover", "Status", "Asked by", "Decided by"],
        ...shown.map((item) => [
          item.employeeId, item.employeeName, companyName(item.company), item.clientSite, kinds[item.kind], item.reason,
          item.date.split("-").reverse().join("-"), item.amount, item.months, fullMonth(item.startMonth), item.recovered, item.balance,
          STATES[stateOf(item)][0], item.requestedBy?.name || "", item.reviewedBy?.name || "",
        ]),
      ],
      `Fines and deductions ${todayStr()}.xlsx`,
      "Deductions"
    );
  const filter = (set) => (event) => {
    set(event.target.value);
    setPage(1);
  };

  const item = asking?.item;
  const overLimit = item?.kind === "FINE" && item.fineLimit && item.amount > item.fineLimit;
  const verb = { APPROVED: "Approve", REJECTED: "Reject", CANCEL: item?.status === "PENDING" ? "Cancel request" : "Stop deduction" }[asking?.action];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Fines & Deductions"
        subtitle={isHQ ? "Fines, advances and losses, taken from the salary by themselves." : canEnter ? "Ask HQ to take a fine, advance or loss from a salary." : "What is taken from salaries, and what is still to recover."}
      >
        {user.role !== ROLES.HR && <CompanySelect value={company} onChange={(value) => { setCompany(value); setPage(1); }} />}
        <button type="button" className="btn-outline" disabled={!shown.length} onClick={exportList}>
          <Icon name="download" size={16} /> Excel
        </button>
        {canEnter && (
          <button type="button" className="btn-primary" onClick={() => { setSuccess(""); setAdding(true); }}>
            <Icon name="plus" size={16} /> Add deduction
          </button>
        )}
      </PageHeader>

      <Notice>{error}</Notice>
      <Notice type="success">{success}</Notice>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {canEnter ? (
          <StatCard label={isHQ ? "Waiting for you" : "Waiting for HQ"} value={data && waiting.length} note={waiting.length ? inr(sum(waiting, "amount")) : "Nothing to decide"} tone={waiting.length ? "warn" : "good"} icon="clock" />
        ) : (
          <StatCard label="Running" value={data && running.length} note="Not fully recovered" icon="clock" />
        )}
        <StatCard label="Still to recover" value={data && inr(sum(running, "balance"))} note={`From ${plural(byPerson.length, "person", "people")}`} icon="wallet" />
        <StatCard label="Recovered" value={data && inr(sum(list, "recovered"))} note="On finalized payslips" icon="check" />
        <StatCard label={`Fines in ${year}`} value={data && fines.length} note={fines.length ? inr(sum(fines, "amount")) : "None"} icon="alert" />
      </div>

      <Panel
        flush
        title="Deductions"
        subtitle={data && plural(shown.length, "entry", "entries")}
        action={
          <div className="flex w-full flex-wrap items-end gap-2.5 sm:w-auto">
            <FormField label="Search" type="search" className="w-full min-w-0 sm:w-48" placeholder="Name, ID, site or reason" value={search} onChange={filter(setSearch)} />
            <FormField label="For" className="min-w-0 flex-1 sm:w-[150px]" value={kind} onChange={filter(setKind)}>
              <option value="">Everything</option>
              {Object.entries(kinds).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </FormField>
            <FormField label="Status" className="min-w-0 flex-1 sm:w-[140px]" value={state} onChange={filter(setState)}>
              <option value="">All</option>
              {Object.entries(STATES).map(([key, [name]]) => <option key={key} value={key}>{name}</option>)}
            </FormField>
          </div>
        }
      >
        <div className="relative overflow-x-auto">
          <table className="table-cards w-full min-w-[940px] text-sm">
            <thead>
              <tr className="table-head">
                <th className="px-5 py-3">Employee</th>
                <th className="px-3 py-3">For</th>
                <th className="px-3 py-3 text-right">Amount</th>
                <th className="px-3 py-3">Taken from</th>
                <th className="px-3 py-3">Recovered</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((row) => {
                const key = stateOf(row);
                const [label, tone] = STATES[key];
                const pending = key === "PENDING";
                const high = row.kind === "FINE" && row.fineLimit && row.amount > row.fineLimit;
                return (
                  <tr key={row._id} className="table-row tabular-nums">
                    <td className="px-5 py-2.5"><Person name={row.employeeName} detail={user.role === ROLES.HR ? row.employeeId : `${row.employeeId} · ${row.clientSite}`} /></td>
                    <td className="max-w-[220px] px-3 py-2.5">
                      <p className="font-medium text-ink-900 dark:text-white">{kinds[row.kind]}</p>
                      <p className="truncate text-xs text-ink-500 dark:text-ink-300" title={row.reason}>{formatDay(row.date)} · {row.reason}</p>
                      {high && <p className="text-xs text-[#9A4300] dark:text-amber-300">Above the limit of {inr(row.fineLimit)} a month</p>}
                    </td>
                    <td data-label="Amount" className="px-3 py-2.5 text-right font-semibold text-ink-900 dark:text-white">
                      {inr(row.amount)}

                    </td>
                    <td data-label="Taken from" className="whitespace-nowrap px-3 py-2.5">
                      {fullMonth(row.startMonth)}
                      {row.months > 1 && <p className="text-xs text-ink-500 dark:text-ink-300">Over {row.months} months</p>}
                    </td>
                    <td data-label="Recovered" className="px-3 py-2.5">
                      {["RUNNING", "DONE", "CLOSED"].includes(key) || row.recovered > 0 ? (
                        <>
                          {inr(row.recovered)}{row.balance > 0 && <span className="block whitespace-nowrap text-xs text-ink-500 dark:text-ink-300">{inr(row.balance)} left</span>}
                          <ProgressBar value={row.recovered} total={row.amount} label={`${inr(row.recovered)} of ${inr(row.amount)} recovered`} />
                        </>
                      ) : "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <Pill tone={tone}>{label}</Pill>
                      {row.reviewRemarks && <p className="mt-0.5 max-w-[160px] truncate text-xs text-ink-500 dark:text-ink-300" title={row.reviewRemarks}>HQ: {row.reviewRemarks}</p>}
                    </td>
                    <td className="row-actions px-5 py-2.5">
                      <div className="flex items-center justify-end gap-2">
                        {isHQ && pending && (
                          <>
                            <button type="button" className="btn-good !px-3" aria-label={`Approve the deduction of ${row.employeeName}`} onClick={() => ask(row, "APPROVED")}>Approve</button>
                            <button type="button" className="btn-bad !px-3" aria-label={`Reject the deduction of ${row.employeeName}`} onClick={() => ask(row, "REJECTED")}>Reject</button>
                          </>
                        )}
                        {canEnter && (
                          <ActionMenu
                            label={`More for the deduction of ${row.employeeName}`}
                            items={[
                              row.status === "APPROVED" && { label: row.messagedAt ? "Tell on WhatsApp again" : "Tell on WhatsApp", icon: "chat", onClick: () => whatsapp.send({ type: "DEDUCTION", id: row._id }) },
                              (pending || (isHQ && key === "RUNNING")) && { label: pending ? "Cancel request" : "Stop deduction", icon: "close", danger: true, onClick: () => ask(row, "CANCEL") },
                            ]}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!shown.length && !error && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-ink-500 dark:text-ink-300">
                    {loading && !data ? "Loading..." : list.length ? "Nothing matches." : "No fines or deductions yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager page={page} limit={PAGE_SIZE} total={shown.length} onChange={setPage} />
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {[["Still to recover, by kind", "Kind", byKind], ["Still to recover, by person", "Person", byPerson]].map(([title, name, rows]) => (
          <ChartCard key={title} title={title} subtitle="Approved and not taken yet" columns={[name, "Amount"]} rows={rows.map((row) => [row.name, inr(row.value)])} empty={data ? "Nothing is left to recover." : "Loading..."}>
            <RankedBars rows={topRows(rows, 8, "others")} format={shortRupees} />
          </ChartCard>
        ))}
      </div>

      {adding && <DeductionForm kinds={kinds} isHQ={isHQ} onClose={() => setAdding(false)} onDone={finish} />}

      {asking && (
        <Modal
          open
          onClose={() => setAsking(null)}
          title={`${verb}?`}
          subtitle={`${item.employeeName} · ${kinds[item.kind]}, ${inr(item.amount)}`}
          footer={
            <>
              <button type="button" className="btn-outline" onClick={() => setAsking(null)}>Go back</button>
              <button type="submit" form="deduction-decision" className={asking.action === "APPROVED" ? "btn-primary" : "btn-danger"} disabled={busy}>{verb}</button>
            </>
          }
        >
          <form id="deduction-decision" onSubmit={decide} className="space-y-4 text-sm text-ink-600 dark:text-ink-300">
            <p>{item.reason}</p>
            {asking.action === "APPROVED" && overLimit && (
              <Notice type="warning">By law, fines may take at most 3% of the wages of a month. For {item.employeeName} that is {inr(item.fineLimit)}, and this fine is higher.</Notice>
            )}
            {asking.action === "CANCEL" && item.status === "APPROVED" && (
              <p>{item.recovered ? `${inr(item.recovered)} was already taken and stays on the payslips. ` : ""}{inr(item.balance)} will not be taken.</p>
            )}
            {asking.action !== "CANCEL" && (
              <FormField label={asking.action === "REJECTED" ? "Reason" : "Remarks (optional)"} required={asking.action === "REJECTED"} rows={2} maxLength={300} value={asking.remarks} onChange={(event) => setAsking({ ...asking, remarks: event.target.value })} />
            )}
            <Notice>{dialogError}</Notice>
          </form>
        </Modal>
      )}
      {whatsapp.dialog}
    </div>
  );
}
