import { useState } from "react";
import api from "../api/axios";
import ChartCard from "../components/charts/ChartCard";
import ColumnChart from "../components/charts/ColumnChart";
import RankedBars from "../components/charts/RankedBars";
import FoundOvertime from "../components/overtime/FoundOvertime";
import OvertimeForm from "../components/overtime/OvertimeForm";
import OvertimeSheets from "../components/overtime/OvertimeSheets";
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
import StatCard from "../components/ui/StatCard";
import { ROLES, isHQ as checkHQ, useAuth } from "../context/AuthContext";
import useApi from "../hooks/useApi";
import { currentMonth, errorMessage, formatDay, fullMonth, inr, plural, shortDay, topRows, weekday } from "../utils/format";

const PAGE_SIZE = 20;
const STATUSES = { PENDING: ["Waiting", "orange"], APPROVED: ["Approved", "green"], REJECTED: ["Rejected", "red"] };

const sum = (list, key) => list.reduce((total, item) => total + (item[key] || 0), 0);
const hoursText = (hours) => `${hours} h`;

// "2 times the hourly pay, on full salary ÷ 26 days ÷ 8 hours"
const ruleText = ({ rate, base, days, normalHours }) =>
  `Paid at ${rate} times the hourly pay: ${base === "BASIC" ? "basic salary" : "full salary"} ÷ ${days || "days in the month"}${days ? " days" : ""} ÷ ${normalHours} hours.`;

export default function Overtime() {
  const { user } = useAuth();
  const isHQ = checkHQ(user);
  const canEnter = user.role !== ROLES.ACCOUNTS;
  const [month, setMonth] = useState(currentMonth());
  const [company, setCompany] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const query = `month=${month}${company ? `&company=${company}` : ""}`;
  const { data, error, loading, reload } = useApi(`/overtime?${query}`);
  const records = data?.records || [];
  const pay = data?.showsPay;

  const [open, setOpen] = useState(null); // { kind: "add" | "sheets" | "review" | "remove", ... }
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [result, setResult] = useState(null); // { text, failed }

  const approved = records.filter((item) => item.status === "APPROVED");
  const waiting = records.filter((item) => item.status === "PENDING");
  const canApprove = waiting.filter((item) => !item.locked);
  const term = search.trim().toLowerCase();
  const shown = records
    .filter((item) => (!status || item.status === status) && [item.employeeName, item.employeeId, item.clientSite].some((text) => String(text || "").toLowerCase().includes(term)))
    .sort((a, b) => (b.status === "PENDING") - (a.status === "PENDING"));

  const byPerson = Object.values(
    approved.reduce((all, item) => {
      all[item.employee] ??= { key: item.employee, name: item.employeeName, value: 0 };
      all[item.employee].value += item.hours;
      return all;
    }, {})
  ).sort((a, b) => b.value - a.value);
  const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const byDay = Array.from({ length: days }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, "0")}`;
    return { date, hours: sum(approved.filter((item) => item.date === date), "hours") };
  });

  const show = (what) => {
    setDialogError("");
    setResult(null);
    setOpen(what);
  };
  const finish = async (reply) => {
    setOpen(null);
    setResult({ text: reply.message, failed: reply.failed || [] });
    await reload();
  };
  const run = async (request) => {
    try {
      setBusy(true);
      setDialogError("");
      await finish((await request()).data);
    } catch (err) {
      setDialogError(errorMessage(err, "Could not save. Please try again."));
    } finally {
      setBusy(false);
    }
  };
  const review = (items, decision) =>
    show({ kind: "review", items, decision, hours: items.length === 1 ? String(items[0].hours) : "", remarks: "" });

  const sendReview = (event) => {
    event.preventDefault();
    const { items, decision, hours, remarks } = open;
    run(() =>
      api.post("/overtime/review", {
        ids: items.map((item) => item._id),
        status: decision,
        remarks,
        ...(items.length === 1 && decision === "APPROVED" && { hours: Number(hours) }),
      })
    );
  };
  const filter = (set) => (event) => {
    set(event.target.value);
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Overtime"
        subtitle={isHQ ? "Extra hours, checked by you and paid with the salary." : canEnter ? "Extra hours of your site. HQ approves them." : "Approved extra hours, paid with the salary."}
      >
        {user.role !== ROLES.HR && <CompanySelect value={company} onChange={(value) => { setCompany(value); setPage(1); }} />}
        <FormField label="Month" type="month" max={currentMonth()} value={month} onChange={(event) => { if (event.target.value) { setMonth(event.target.value); setPage(1); setResult(null); } }} />
        <button type="button" className="btn-outline" onClick={() => show({ kind: "sheets" })}>
          <Icon name="download" size={16} /> Overtime sheet
        </button>
        {canEnter && (
          <button type="button" className="btn-primary" onClick={() => show({ kind: "add" })}>
            <Icon name="plus" size={16} /> Add overtime
          </button>
        )}
      </PageHeader>

      <Notice>{error}</Notice>
      {result && (
        <Notice type={result.failed.length ? "warning" : "success"}>
          <p>{result.text}</p>
          {result.failed.map((item) => <p key={`${item.name} ${item.date}`} className="mt-1">{item.name}, {shortDay(item.date)}: {item.reason}</p>)}
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Approved hours" value={data && sum(approved, "hours")} note={fullMonth(month)} icon="overtime" />
        {pay ? (
          <StatCard label="Overtime pay" value={data && inr(sum(approved, "amount"))} note="Before deductions" icon="wallet" />
        ) : (
          <StatCard label="Days with overtime" value={data && approved.length} note="Approved" icon="calendar" />
        )}
        <StatCard label="People" value={data && byPerson.length} note="With approved overtime" icon="users" />
        {canEnter ? (
          <StatCard
            label={isHQ ? "Waiting for you" : "Waiting for HQ"}
            value={data && waiting.length}
            note={data && (data.found.length ? `${data.found.length} more found in attendance` : waiting.length ? `${sum(waiting, "hours")} hours` : "Nothing to decide")}
            tone={waiting.length || data?.found.length ? "warn" : "good"}
            icon="clock"
          />
        ) : (
          <StatCard label="Average" value={data && (byPerson.length ? hoursText(Math.round((sum(approved, "hours") / byPerson.length) * 10) / 10) : "—")} note="For each person" icon="trend" />
        )}
      </div>

      {canEnter && data?.found.length > 0 && (
        <FoundOvertime key={query} found={data.found} rules={data.rules} isHQ={isHQ} onDone={finish} />
      )}

      <Panel
        flush
        title={`Overtime, ${fullMonth(month)}`}
        subtitle={data && (pay ? ruleText(data.rules) : plural(shown.length, "entry", "entries"))}
        action={
          <div className="flex w-full flex-wrap items-end gap-2.5 sm:w-auto">
            <FormField label="Search" type="search" className="min-w-0 flex-1 sm:w-48" placeholder="Name, ID or site" value={search} onChange={filter(setSearch)} />
            {canEnter && (
              <FormField label="Status" className="w-[130px]" value={status} onChange={filter(setStatus)}>
                <option value="">All</option>
                {Object.entries(STATUSES).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
              </FormField>
            )}
            {isHQ && canApprove.length > 1 && (
              <button type="button" className="btn-good" onClick={() => review(canApprove, "APPROVED")}>Approve all {canApprove.length}</button>
            )}
          </div>
        }
      >
        <div className="relative overflow-x-auto">
          <table className="table-cards w-full min-w-[880px] text-sm">
            <thead>
              <tr className="table-head">
                <th className="px-5 py-3">Employee</th>
                <th className="px-3 py-3">Date</th>
                <th className="px-3 py-3">In and out</th>
                <th className="px-3 py-3 text-right">Overtime</th>
                {pay && <th className="px-3 py-3 text-right">Amount</th>}
                <th className="px-3 py-3">Reason</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((item) => {
                const [label, tone] = STATUSES[item.status];
                const pending = item.status === "PENDING";
                return (
                  <tr key={item._id} className="table-row tabular-nums">
                    <td className="px-5 py-2.5"><Person name={item.employeeName} detail={user.role === ROLES.HR ? item.employeeId : `${item.employeeId} · ${item.clientSite}`} /></td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {weekday(item.date)}, {shortDay(item.date)}
                      {item.dayOff && <p className="text-xs text-ink-500 dark:text-ink-300">Worked on a day off</p>}
                    </td>
                    <td data-label="In and out" className="whitespace-nowrap px-3 py-2.5">{item.checkIn || "—"} – {item.checkOut || "—"}</td>
                    <td data-label="Overtime" className="px-3 py-2.5 text-right font-semibold text-ink-900 dark:text-white">{hoursText(item.hours)}</td>
                    {pay && (
                      <td data-label="Amount" className="px-3 py-2.5 text-right">
                        {item.rate ? inr(item.amount) : <span className="text-xs">No salary set</span>}
                        {item.rate > 0 && <p className="text-xs text-ink-500 dark:text-ink-300">₹{item.rate.toFixed(2)} an hour</p>}
                      </td>
                    )}
                    <td className="max-w-[200px] px-3 py-2.5">
                      <p className="truncate" title={item.reason}>{item.reason || "—"}</p>
                      {item.reviewRemarks && <p className="truncate text-xs text-ink-500 dark:text-ink-300" title={item.reviewRemarks}>HQ: {item.reviewRemarks}</p>}
                    </td>
                    <td className="px-3 py-2.5">
                      <Pill tone={tone}>{label}</Pill>
                      {item.changed && item.status !== "REJECTED" && !item.locked && <p className="mt-0.5 text-xs text-[#9A4300] dark:text-amber-300">Attendance changed since</p>}
                      {item.locked && <p className="mt-0.5 text-xs text-ink-500 dark:text-ink-300">{item.status === "APPROVED" ? "On the payslip" : "Payslip finalized"}</p>}
                    </td>
                    <td className="row-actions px-5 py-2.5">
                      <div className="flex items-center justify-end gap-2">
                        {isHQ && pending && (
                          <>
                            {!item.locked && <button type="button" className="btn-good" aria-label={`Approve overtime of ${item.employeeName}, ${shortDay(item.date)}`} onClick={() => review([item], "APPROVED")}>Approve</button>}
                            <button type="button" className="btn-bad" aria-label={`Reject overtime of ${item.employeeName}, ${shortDay(item.date)}`} onClick={() => review([item], "REJECTED")}>Reject</button>
                          </>
                        )}
                        {canEnter && !item.locked && (isHQ || pending) && (
                          <ActionMenu
                            label={`More for the overtime of ${item.employeeName}, ${shortDay(item.date)}`}
                            items={[
                              isHQ && !pending && { label: item.status === "APPROVED" ? "Change hours" : "Approve after all", icon: "edit", onClick: () => review([item], "APPROVED") },
                              isHQ && item.status === "APPROVED" && { label: "Reject", icon: "x", onClick: () => review([item], "REJECTED") },
                              { label: "Remove", icon: "trash", danger: true, onClick: () => show({ kind: "remove", item }) },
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
                  <td colSpan={8} className="px-5 py-10 text-center text-ink-500 dark:text-ink-300">
                    {loading && !data ? "Loading..." : records.length ? "Nothing matches." : "No overtime in this month yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager page={page} limit={PAGE_SIZE} total={shown.length} onChange={setPage} />
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Overtime by day"
          subtitle="Approved hours"
          columns={["Day", "Hours"]}
          rows={approved.length ? byDay.filter((row) => row.hours).map((row) => [formatDay(row.date), row.hours]) : []}
          empty={data ? "Approved overtime appears here." : "Loading..."}
        >
          <ColumnChart data={byDay} xKey="date" series={[["hours", "Overtime"]]} height={300} formatX={(date) => (/-(01|05|10|15|20|25|30)$/.test(date) ? String(Number(date.slice(8))) : "")} formatTip={formatDay} formatValue={(value) => plural(value, "hour")} />
        </ChartCard>
        <ChartCard
          title="Most overtime"
          subtitle="Approved hours by person"
          columns={["Person", "Hours"]}
          rows={byPerson.map((row) => [row.name, row.value])}
          empty={data ? "Approved overtime appears here." : "Loading..."}
        >
          <RankedBars rows={topRows(byPerson, 8, "others")} format={hoursText} />
        </ChartCard>
      </div>

      {open?.kind === "add" && <OvertimeForm month={month} isHQ={isHQ} onClose={() => setOpen(null)} onDone={finish} />}
      {open?.kind === "sheets" && <OvertimeSheets month={month} query={query} records={records} pay={pay} onClose={() => setOpen(null)} />}

      <Modal
        open={open?.kind === "remove"}
        onClose={() => setOpen(null)}
        title="Remove this overtime?"
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setOpen(null)}>Go back</button>
            <button type="button" className="btn-danger" disabled={busy} onClick={() => run(() => api.delete(`/overtime/${open.item._id}`))}>Remove</button>
          </>
        }
      >
        {open?.item && <p className="mb-3 text-sm text-ink-600 dark:text-ink-300">{open.item.employeeName}, {formatDay(open.item.date)}, {hoursText(open.item.hours)}.</p>}
        <Notice>{dialogError}</Notice>
      </Modal>

      {open?.kind === "review" && (
        <Modal
          open
          onClose={() => setOpen(null)}
          title={open.decision === "APPROVED" ? (open.items.length === 1 ? "Approve overtime" : `Approve ${open.items.length} entries?`) : "Reject overtime"}
          subtitle={open.items.length === 1 ? `${open.items[0].employeeName} · ${formatDay(open.items[0].date)}` : undefined}
          footer={
            <>
              <button type="button" className="btn-outline" onClick={() => setOpen(null)}>Go back</button>
              <button type="submit" form="overtime-review" className={open.decision === "APPROVED" ? "btn-primary" : "btn-danger"} disabled={busy}>
                {open.decision === "APPROVED" ? "Approve" : "Reject"}
              </button>
            </>
          }
        >
          <form id="overtime-review" onSubmit={sendReview} className="space-y-4">
            {open.items.length > 1 ? (
              <p className="text-sm text-ink-600 dark:text-ink-300">
                {sum(open.items, "hours")} hours for {plural(new Set(open.items.map((item) => item.employee)).size, "person", "people")}{pay ? `, ${inr(sum(open.items, "amount"))}` : ""}.
              </p>
            ) : (
              open.decision === "APPROVED" && (
                <FormField label="Hours to pay" type="number" min="0.5" max="16" step="0.5" required value={open.hours} onChange={(event) => setOpen({ ...open, hours: event.target.value })} />
              )
            )}
            <FormField label={open.decision === "APPROVED" ? "Remarks (optional)" : "Reason"} required={open.decision === "REJECTED"} rows={2} maxLength={300} value={open.remarks} onChange={(event) => setOpen({ ...open, remarks: event.target.value })} />
            <Notice>{dialogError}</Notice>
          </form>
        </Modal>
      )}
    </div>
  );
}
