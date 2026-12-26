import { useCallback, useEffect, useState } from "react";
import api from "../api/axios";
import ChartCard from "../components/charts/ChartCard";
import ColumnChart from "../components/charts/ColumnChart";
import RankedBars from "../components/charts/RankedBars";
import { EXIT_TYPES, RecordExit } from "../components/employees/EmploymentChanges";
import MarkPaid, { MODES } from "../components/MarkPaid";
import CompanySelect from "../components/ui/CompanySelect";
import EmployeeSelect from "../components/ui/EmployeeSelect";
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
import useApi from "../hooks/useApi";
import { downloadFile } from "../utils/download";
import { daysBetween, errorMessage, formatDay, fullMonth, inr, plural, shortDay, shortMonth, todayStr } from "../utils/format";

const PAGE_SIZE = 20;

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

const CLEARANCE_SHORT = {
  assetsReturned: "Items returned",
  idCardReturned: "ID card returned",
  siteHandover: "Site handed over",
  duesChecked: "Dues checked",
};

const STATUSES = {
  OPEN: ["In progress", "orange"],
  SETTLED: ["Ready to pay", "blue"],
  PAID: ["Paid", "green"],
  CANCELLED: ["Cancelled", "gray"],
};

// Where an exit in progress stands: [text, tone]
const stateOf = (exit) => {
  if (exit.status === "SETTLED") return exit.netAmount < 0 ? ["To recover", "orange"] : STATUSES.SETTLED;
  const days = daysBetween(exit.lastWorkingDay, todayStr());
  if (days < 0) return [`Leaves ${shortDay(exit.lastWorkingDay)}`, "blue"];
  if (days === 0) return ["Leaving today", "blue"];
  return days > 7 ? [`${days} days, overdue`, "orange"] : [`Left ${plural(days, "day")} ago`, "gray"];
};
const amountOf = (exit) => (exit.status === "OPEN" ? exit.estimate : exit.netAmount);
const amountText = (amount) =>
  amount === null || amount === undefined ? "Not ready" : amount < 0 ? `Recover ${inr(-amount)}` : inr(amount);

const STAYS = [
  ["Under 3 m", 3],
  ["3 to 12 m", 12],
  ["1 to 2 y", 24],
  ["Over 2 y", Infinity],
];
const monthsStayed = ({ joinedOn, lastWorkingDay }) =>
  (Number(lastWorkingDay.slice(0, 4)) - Number(joinedOn.slice(0, 4))) * 12 +
  Number(lastWorkingDay.slice(5, 7)) - Number(joinedOn.slice(5, 7)) -
  (lastWorkingDay.slice(8) < joinedOn.slice(8) ? 1 : 0);

export default function Exits() {
  const [company, setCompany] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(`/exits${company ? `?company=${company}` : ""}`);
  const [opened, setOpened] = useState(null); // { id, paying }
  const [choosing, setChoosing] = useState(null); // { id, employee }: who is leaving
  const [leaver, setLeaver] = useState(null);
  const [message, setMessage] = useState("");
  const exits = data?.exits || [];

  const today = todayStr();
  const year = today.slice(0, 4);
  const current = exits
    .filter((exit) => ["OPEN", "SETTLED"].includes(exit.status))
    .sort((a, b) => a.lastWorkingDay.localeCompare(b.lastWorkingDay));
  const overdue = current.filter((exit) => exit.status === "OPEN" && daysBetween(exit.lastWorkingDay, today) > 7).length;
  const left = exits.filter(
    (exit) => exit.status !== "CANCELLED" && exit.lastWorkingDay.startsWith(year) && exit.lastWorkingDay <= today
  );
  // Someone leaving today is still active
  const team = (data?.activeEmployees || 0) + left.filter((exit) => exit.lastWorkingDay < today).length;
  const toPay = current.map(amountOf).filter((amount) => amount > 0);
  const waits = left
    .filter((exit) => exit.settledAt)
    .map((exit) => Math.max(0, daysBetween(exit.lastWorkingDay, new Date(exit.settledAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }))));

  const months = Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, "0")}`;
    return { month, count: left.filter((exit) => exit.lastWorkingDay.startsWith(month)).length };
  });
  const reasons = Object.entries(EXIT_TYPES)
    .map(([key, name]) => ({ key, name, value: left.filter((exit) => exit.type === key).length }))
    .filter((row) => row.value)
    .sort((a, b) => b.value - a.value);
  const known = left.filter((exit) => exit.joinedOn).map(monthsStayed);
  const stays = STAYS.map(([name, limit], index) => ({
    name,
    count: known.filter((count) => count < limit && count >= (STAYS[index - 1]?.[1] ?? -Infinity)).length,
  }));

  const term = search.trim().toLowerCase();
  const listed = exits.filter(
    (exit) =>
      (!status || exit.status === status) &&
      [exit.employeeName, exit.employeeId, exit.clientSite].some((text) => String(text || "").toLowerCase().includes(term))
  );
  const empty = loading ? "Loading..." : `Nobody has left in ${year}.`;

  return (
    <div className="space-y-5">
      <PageHeader title="Exits & Settlement" subtitle="Follow each person from notice to final payment.">
        <CompanySelect value={company} onChange={(value) => { setCompany(value); setPage(1); }} />
        <button type="button" className="btn-primary" onClick={() => { setMessage(""); setChoosing({ id: "" }); }}>
          <Icon name="plus" size={16} /> Record exit
        </button>
      </PageHeader>

      <Notice>{error}</Notice>
      <Notice type="success">{message}</Notice>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="In progress" value={data && current.length} note={data && (overdue ? `${overdue} waiting over 7 days` : "None waiting over 7 days")} tone={overdue ? "warn" : undefined} icon="exit" />
        <StatCard label={`Left in ${year}`} value={data && left.length} note={data && (team ? `${Math.round((left.length / team) * 100)}% of the team` : "No employees yet")} icon="users" />
        <StatCard label="To pay out" value={data && inr(toPay.reduce((sum, amount) => sum + amount, 0))} note={plural(toPay.length, "settlement")} icon="wallet" />
        <StatCard label="Days to settle" value={data && (waits.length ? Math.round(waits.reduce((sum, days) => sum + days, 0) / waits.length) : "—")} note={waits.length || !data ? `Average in ${year}` : `None settled in ${year}`} icon="clock" />
      </div>

      <h2 className="card-title !text-lg">In progress</h2>
      {current.length ? (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {current.map((exit) => {
            const [text, tone] = stateOf(exit);
            const paying = exit.status === "SETTLED";
            return (
              <li key={exit._id} className="card flex flex-col p-4">
                <div className="flex items-center justify-between gap-2">
                  <Person name={exit.employeeName} detail={`${exit.employeeId}, last day ${shortDay(exit.lastWorkingDay)}`} />
                  <Pill tone={tone}>{text}</Pill>
                </div>
                <ul className="my-4 grid grid-cols-2 gap-2.5 text-[13px]">
                  {Object.entries(CLEARANCE_SHORT).map(([key, label]) => {
                    const done = exit.clearance[key];
                    return (
                      <li key={key} className={`flex items-center gap-2 ${done ? "text-ink-900 dark:text-white" : "text-ink-600 dark:text-ink-300"}`}>
                        <span aria-hidden="true" className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full ${done ? "bg-[#2F8A2B] text-white" : "border-[1.5px] border-ink-300 dark:border-ink-600"}`}>
                          {done && <Icon name="tick" size={11} />}
                        </span>
                        {label}<span className="sr-only">: {done ? "yes" : "not yet"}</span>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-auto flex items-end justify-between gap-3 border-t border-ink-100 pt-3 dark:border-ink-800">
                  <div>
                    <p className="text-[13px] text-ink-500 dark:text-ink-300">{paying ? "Settlement" : "Settlement so far"}</p>
                    <p className="font-semibold text-ink-900 dark:text-white">{amountText(amountOf(exit))}</p>
                  </div>
                  <button type="button" className={paying ? "btn-primary" : "btn-soft"} aria-label={`${paying ? "Mark paid" : "Continue"}: ${exit.employeeName}`} onClick={() => setOpened({ id: exit._id, paying })}>
                    {paying ? "Mark paid" : "Continue"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="card px-6 py-8 text-center text-sm text-ink-500 dark:text-ink-300">{loading ? "Loading..." : "Nobody is leaving at the moment."}</p>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <ChartCard title="People leaving" subtitle={`Each month, ${year}`} columns={["Month", "People"]} rows={left.length ? months.map((row) => [fullMonth(row.month), row.count]) : []} empty={empty}>
          <ColumnChart data={months} series={[["count", "People"]]} height={170} formatX={(month) => shortMonth(month)[0]} formatTip={fullMonth} />
        </ChartCard>
        <ChartCard title="Why they left" subtitle={year} columns={["Reason", "People"]} rows={reasons.map((row) => [row.name, row.value])} empty={empty}>
          <RankedBars rows={reasons} />
        </ChartCard>
        <ChartCard title="How long they stayed" subtitle={`When they left, ${year}`} columns={["Time with the group", "People"]} rows={known.length ? stays.map((row) => [row.name, row.count]) : []} empty={empty}>
          <ColumnChart data={stays} xKey="name" series={[["count", "People"]]} labels height={170} />
        </ChartCard>
      </div>

      <Panel
        flush
        title="All exits"
        subtitle={plural(listed.length, "exit")}
        action={
          <div className="flex w-full flex-wrap items-end gap-2.5 sm:w-auto">
            <FormField label="Search" type="search" className="min-w-0 flex-1 sm:w-56" placeholder="Name, ID or site" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
            <FormField label="Status" className="w-[150px]" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="">All</option>
              {Object.entries(STATUSES).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
            </FormField>
          </div>
        }
      >
        <div className="relative overflow-x-auto">
          <table className="table-cards w-full min-w-[820px] text-sm">
            <thead>
              <tr className="table-head">
                <th className="px-5 py-3">Employee</th>
                <th className="px-3 py-3">Leaving</th>
                <th className="px-3 py-3">Last working day</th>
                <th className="px-3 py-3 text-right">Settlement</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {listed.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((exit) => (
                <tr key={exit._id} className="table-row">
                  <td className="px-5 py-2.5"><Person name={exit.employeeName} detail={`${exit.employeeId} · ${exit.clientSite}`} /></td>
                  <td className="max-w-[240px] px-3 py-2.5">
                    {EXIT_TYPES[exit.type]}
                    <p className="truncate text-xs text-ink-500 dark:text-ink-300" title={exit.reason}>{exit.reason}</p>
                  </td>
                  <td data-label="Last day" className="whitespace-nowrap px-3 py-2.5">{formatDay(exit.lastWorkingDay)}</td>
                  <td data-label="Settlement" className="px-3 py-2.5 text-right font-semibold tabular-nums text-ink-900 dark:text-white">{exit.status === "CANCELLED" ? "—" : amountText(amountOf(exit))}</td>
                  <td className="px-3 py-2.5"><Pill tone={STATUSES[exit.status][1]}>{STATUSES[exit.status][0]}</Pill></td>
                  <td className="px-5 py-2.5 text-right">
                    {exit.status !== "CANCELLED" && (
                      <button type="button" className="btn-soft" aria-label={`Open settlement of ${exit.employeeName}`} onClick={() => setOpened({ id: exit._id })}>Open</button>
                    )}
                  </td>
                </tr>
              ))}
              {!listed.length && !error && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-ink-500 dark:text-ink-300">{loading ? "Loading..." : exits.length ? "No exits match." : "No exits recorded."}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager page={page} limit={PAGE_SIZE} total={listed.length} onChange={setPage} />
      </Panel>

      <Modal
        open={!!choosing}
        onClose={() => setChoosing(null)}
        title="Record exit"
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setChoosing(null)}>Cancel</button>
            <button type="button" className="btn-primary" disabled={!choosing?.employee} onClick={() => { setLeaver(choosing.employee); setChoosing(null); }}>Continue</button>
          </>
        }
      >
        <label className="label" htmlFor="exit-employee">Who is leaving?</label>
        <EmployeeSelect id="exit-employee" value={choosing?.id || ""} onChange={(id, employee) => setChoosing({ id, employee })} />
        <p className="mt-2 text-xs text-ink-500 dark:text-ink-300">
          For someone who is already inactive, open their row menu in All Employees.
        </p>
      </Modal>
      {leaver && (
        <RecordExit
          employee={{ ...leaver, isActive: true }}
          onClose={() => setLeaver(null)}
          onDone={(text) => {
            setLeaver(null);
            setMessage(text);
            reload();
          }}
        />
      )}

      {opened && (
        <Settlement
          id={opened.id}
          paying={opened.paying}
          onChanged={reload}
          onClose={() => {
            setOpened(null);
            reload(); // the ticks and the amount so far
          }}
        />
      )}
    </div>
  );
}

// Where an amount that is still owed is recovered in the settlement
const RECOVERED_AS = { ADVANCE: "advanceRecovery", UNIFORM: "assetRecovery", DAMAGE: "assetRecovery", FINE: "otherRecovery", OTHER: "otherRecovery" };

const toForm = (exit) => ({
  ...Object.fromEntries(AMOUNTS.map((key) => [key, String(exit[key] || 0)])),
  clearance: { ...exit.clearance },
  remarks: exit.remarks || "",
});

function Settlement({ id, paying, onChanged, onClose }) {
  const [state, setState] = useState(null); // { exit, facts }
  const [form, setForm] = useState(null);
  const [asking, setAsking] = useState(null); // { status, text, button }
  const [marking, setMarking] = useState(false);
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
      .then(({ data }) => {
        show(data);
        setMarking(Boolean(paying) && data.exit.status === "SETTLED");
      })
      .catch((err) => setError(errorMessage(err, "Could not open this settlement.")));
  }, [id, paying, show]);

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
  const owed = facts?.owed || [];
  const recovered = owed.reduce((all, item) => {
    const key = RECOVERED_AS[item.kind];
    return { ...all, [key]: (all[key] || 0) + item.balance };
  }, {});
  const net = form ? salary + sum(PAYMENTS) - sum(RECOVERIES) : 0;

  const amountField = (key, label, hint) => (
    <FormField key={key} label={`${label} (₹)`} type="number" min="0" step="1" disabled={!open} hint={hint} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
  );

  return (
    <Modal
      open
      wide="extra"
      title="Final settlement"
      subtitle={exit && `${exit.employeeName} · ${exit.employeeId} · ${STATUSES[exit.status][0]}`}
      onClose={marking ? () => {} : onClose}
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
                    <button className="btn-primary" disabled={busy} onClick={() => setMarking(true)}>Mark as paid</button>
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
                Finalize the payslip for {facts.draftMonths.map(fullMonth).join(", ")} in Payroll first.
              </Notice>
            )}
            {open && facts.lastPayslipMissing && (
              <Notice type="warning">
                There is no payslip for {fullMonth(facts.lastMonth)} yet, so that salary is not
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
              {open && owed.length > 0 && (
                <div className="mb-3">
                  <Notice type="warning">
                    <p className="font-medium">Still to recover from this employee</p>
                    {owed.map((item) => <p key={item._id} className="mt-1 flex justify-between gap-3"><span>{item.label}</span><span className="tabular-nums">{inr(item.balance)}</span></p>)}
                    <button type="button" className="btn-outline btn-small mt-3" onClick={() => setForm({ ...form, ...Object.fromEntries(Object.entries(recovered).map(([key, value]) => [key, String(value)])) })}>
                      Fill in these amounts
                    </button>
                  </Notice>
                </div>
              )}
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
                ...facts.salaries.map((slip) => [`Salary, ${fullMonth(slip.month)}`, slip.netPay]),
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
                exit.status === "PAID" && exit.paymentMode && ["Paid by", [MODES[exit.paymentMode], exit.paymentReference].filter(Boolean).join(", ")],
              ].filter(Boolean).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-ink-600 dark:text-ink-300">{label}</dt>
                  <dd className="text-right font-medium text-ink-900 dark:text-white">{value}</dd>
                </div>
              ))}
            </dl>
          </aside>
        </div>
      )}
      {marking && (
        <MarkPaid
          items={[{ _id: id, type: "SETTLEMENT", amount: exit.netAmount, employeeName: exit.employeeName }]}
          onClose={() => setMarking(false)}
          onDone={async (text) => {
            setMarking(false);
            await run(async () => {
              show((await api.get(`/exits/${id}`)).data);
              await onChanged();
              setMessage(text);
            });
          }}
        />
      )}
    </Modal>
  );
}
