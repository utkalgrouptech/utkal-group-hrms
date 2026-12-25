import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api/axios";
import ChartCard from "../components/charts/ChartCard";
import ColumnChart from "../components/charts/ColumnChart";
import RankedBars from "../components/charts/RankedBars";
import LeaveBalances from "../components/LeaveBalances";
import LeaveTimeline from "../components/LeaveTimeline";
import ActionMenu from "../components/ui/ActionMenu";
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
import Tabs from "../components/ui/Tabs";
import { ROLES, useAuth } from "../context/AuthContext";
import useApi from "../hooks/useApi";
import { errorMessage, formatDay, fullMonth, plural, shortDay, shortMonth, todayStr } from "../utils/format";

const PAGE_SIZE = 20;

const LEAVE_TYPES = [
  { value: "EARNED", label: "Earned leave" },
  { value: "SICK", label: "Sick leave" },
  { value: "CASUAL", label: "Casual leave" },
  { value: "UNPAID", label: "Unpaid leave" },
];
const typeLabel = (value) => LEAVE_TYPES.find((t) => t.value === value)?.label || value;

const shortType = (value) => typeLabel(value).replace(" leave", "");

const STATUSES = {
  PENDING: ["Waiting", "orange"],
  APPROVED: ["Approved", "green"],
  REJECTED: ["Rejected", "red"],
  CANCELLED: ["Cancelled", "gray"],
};

const leaveDates = ({ startDate, endDate }) =>
  startDate === endDate ? shortDay(startDate) : `${shortDay(startDate)} to ${shortDay(endDate)}`;

const emptyForm = () => ({
  employee: "",
  type: "EARNED",
  startDate: todayStr(),
  endDate: todayStr(),
  reason: "",
});

// The balance already counts waiting requests, including the one being decided.
function BalanceLine({ balance, deciding }) {
  if (!balance) return null;
  const { available } = balance;
  const days = (count) => `${count} day${count === 1 ? "" : "s"}`;
  return (
    <p className="mt-1 text-xs text-ink-600 dark:text-ink-300">
      {available < 0
        ? `${deciding ? "With this request, paid" : "Paid"} leave is over the limit by ${days(-available)}.`
        : `Paid leave ${deciding ? "left after this request" : "available"}: ${days(available)}`}
    </p>
  );
}

export default function Leaves() {
  const { user } = useAuth();
  const isHQ = user.role !== ROLES.HR;

  const [tab, setTab] = useState("requests");
  const [status, setStatus] = useState("PENDING");
  const [company, setCompany] = useState("");
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ ...(status && { status }), ...(company && { company }) });
  const { data, error, loading, reload } = useApi(`/leaves?${query}`);
  const { data: insights, error: insightsError, reload: reloadInsights } = useApi(
    `/insights/leaves${company ? `?company=${company}` : ""}`
  );
  const leaves = data?.leaves || [];
  const shown = leaves.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // "Request leave" on the dashboard opens the form straight away
  const [params] = useSearchParams();
  const [form, setForm] = useState(() => (params.has("new") ? emptyForm() : null));
  const [decision, setDecision] = useState(null); // { leave, action }
  const [remarks, setRemarks] = useState("");
  const [asUnpaid, setAsUnpaid] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");

  // The balance shown in the open dialog, for the month the leave starts in
  const leave = form || (decision?.action === "APPROVED" ? decision.leave : null);
  const { data: balances } = useApi(
    leave?.employee && leave.startDate
      ? `/leaves/balances?month=${leave.startDate.slice(0, 7)}`
      : null
  );
  const balance = balances?.balances.find((row) => row.employee === leave?.employee);

  const save = async (request, done) => {
    try {
      setSaving(true);
      setFormError("");
      const response = await request();
      setSuccess(response.data.message);
      done();
      await Promise.all([reload(), reloadInsights()]);
    } catch (err) {
      setFormError(errorMessage(err, "Could not save. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const submitRequest = (e) => {
    e.preventDefault();
    save(() => api.post("/leaves", form), () => setForm(null));
  };

  const openDecision = (leave, action) => {
    setRemarks("");
    setAsUnpaid(false);
    setFormError("");
    setDecision({ leave, action });
  };

  const submitDecision = (e) => {
    e.preventDefault();
    const { leave, action } = decision;
    save(
      () =>
        action === "CANCELLED"
          ? api.patch(`/leaves/${leave._id}/cancel`)
          : api.patch(`/leaves/${leave._id}/review`, { status: action, remarks, asUnpaid }),
      () => setDecision(null)
    );
  };

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const verb = { APPROVED: "Approve", REJECTED: "Reject", CANCELLED: "Cancel" }[decision?.action];

  const year = todayStr().slice(0, 4);
  const byType = insights?.byType || [];

  return (
    <div className="space-y-5">
      <PageHeader title="Leaves" subtitle={isHQ ? "Decide requests and see who is away." : "Ask for leave and see who is away."}>
        {isHQ && tab === "requests" && (
          <CompanySelect value={company} onChange={(value) => { setCompany(value); setPage(1); }} />
        )}
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[["requests", "Requests"], ["balances", "Balances"]]}
        />
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            setFormError("");
            setSuccess("");
            setForm(emptyForm());
          }}
        >
          <Icon name="plus" size={16} /> Request leave
        </button>
      </PageHeader>

      <Notice>{error || insightsError}</Notice>
      <Notice type="success">{success}</Notice>

      {tab === "balances" && <LeaveBalances />}

      {tab === "requests" && (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard
              label={isHQ ? "Waiting for you" : "Waiting for HQ"}
              value={insights?.waiting}
              note={insights && (insights.waiting ? (insights.oldestWaiting ? `Oldest is ${plural(insights.oldestWaiting, "day")}` : "All asked today") : "Nothing to decide")}
              tone={insights?.waiting ? "warn" : "good"}
              icon="clock"
            />
            <StatCard
              label="Away today"
              value={insights?.awayToday}
              note={insights && (insights.employees ? `${Math.round((insights.awayToday / insights.employees) * 100)}% of the team` : "No employees yet")}
              icon="users"
            />
            <StatCard label="Paid days used" value={insights?.paidDays} note={insights && `Of ${insights.earned} earned in ${year}`} icon="calendar" />
            <StatCard label="Unpaid days" value={insights?.unpaidDays} note={`In ${year}`} icon="wallet" />
          </div>

          {insights && (
            <LeaveTimeline start={insights.window.start} end={insights.window.end} away={insights.away} typeName={shortType} />
          )}

          <Panel
            flush
            title={status ? `Requests ${STATUSES[status][0].toLowerCase()}` : "All requests"}
            subtitle={data && (status === "PENDING" && isHQ ? `${leaves.length} to decide` : plural(leaves.length, "request"))}
            action={
              <FormField label="Status" className="w-[150px]" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
                <option value="">All</option>
                {Object.entries(STATUSES).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
              </FormField>
            }
          >
            <div className="relative overflow-x-auto">
              <table className="table-cards w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="table-head">
                    <th className="px-5 py-3">Employee</th>
                    <th className="px-3 py-3">Leave</th>
                    <th className="px-3 py-3">Days</th>
                    <th className="px-3 py-3">Reason</th>
                    <th className="px-3 py-3">{status === "PENDING" ? "Paid balance" : "Status"}</th>
                    {status === "PENDING" && <th className="px-3 py-3">Same site</th>}
                    <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((leave) => {
                    const pending = leave.status === "PENDING";
                    const extra = insights?.requests[leave._id];
                    const [label, tone] = STATUSES[leave.status];
                    return (
                      <tr key={leave._id} className="table-row">
                        <td className="px-5 py-2.5">
                          <Person name={leave.employeeName} detail={isHQ ? leave.clientSite : leave.employeeId} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                            <p className="text-ink-900 dark:text-white">{leaveDates(leave)}</p>
                            <p className="text-xs text-ink-500 dark:text-ink-300">{shortType(leave.type)}</p>
                          </td>
                        <td className="whitespace-nowrap px-3 py-2.5">{plural(leave.days, "day")}</td>
                        <td className="max-w-[200px] px-3 py-2.5">
                          <p className="truncate" title={leave.reason}>{leave.reason}</p>
                          {leave.reviewRemarks && (
                            <p className="truncate text-xs text-ink-500 dark:text-ink-300" title={leave.reviewRemarks}>HQ: {leave.reviewRemarks}</p>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {status !== "PENDING" ? (
                            <Pill tone={tone}>{label}</Pill>
                          ) : leave.type === "UNPAID" ? (
                            <Pill>Unpaid leave</Pill>
                          ) : extra ? (
                            <Pill tone={extra.leftAfter < 0 ? "red" : extra.leftAfter <= 1 ? "orange" : "green"}>
                              {extra.leftAfter < 0 ? `${plural(-extra.leftAfter, "day")} over` : `${plural(extra.leftAfter, "day")} left`}
                            </Pill>
                          ) : "—"}
                        </td>
                        {status === "PENDING" && (
                          <td className="whitespace-nowrap px-3 py-2.5">
                            {!extra ? "—" : extra.othersAway ? `${plural(extra.othersAway, "other")} away` : "No one else away"}
                          </td>
                        )}
                        <td className="px-5 py-2.5">
                          <div className="flex items-center justify-end gap-2">
                            {isHQ && pending && (
                              <>
                                <button type="button" className="btn-good" aria-label={`Approve leave of ${leave.employeeName}`} onClick={() => openDecision(leave, "APPROVED")}>Approve</button>
                                <button type="button" className="btn-bad" aria-label={`Reject leave of ${leave.employeeName}`} onClick={() => openDecision(leave, "REJECTED")}>Reject</button>
                              </>
                            )}
                            {(pending || (isHQ && leave.status === "APPROVED")) && (
                              <ActionMenu
                                label={`More for the leave of ${leave.employeeName}`}
                                items={[{ label: "Cancel leave", icon: "close", danger: true, onClick: () => openDecision(leave, "CANCELLED") }]}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {leaves.length === 0 && !error && (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-ink-500 dark:text-ink-300">
                        {loading ? "Loading..." : status === "PENDING" ? "No requests are waiting." : "No leave requests found."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pager page={page} limit={PAGE_SIZE} total={leaves.length} onChange={setPage} />
          </Panel>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard
              title="Leave taken"
              subtitle="Days each month"
              columns={["Month", "Paid", "Unpaid"]}
              rows={(insights?.months || []).some((row) => row.paid || row.unpaid) ? insights.months.map((row) => [fullMonth(row.month), row.paid, row.unpaid]) : []}
              empty={insights ? "Approved leave appears here." : "Loading..."}
            >
              <ColumnChart
                data={insights?.months}
                series={[["paid", "Paid"], ["unpaid", "Unpaid"]]}
                stacked
                formatX={shortMonth}
                formatTip={fullMonth}
                formatValue={(value) => plural(value, "day")}
              />
            </ChartCard>
            <ChartCard
              title="By type"
              subtitle={`Days in ${year}`}
              columns={["Type", "Days"]}
              rows={byType.some((row) => row.days) ? byType.map((row) => [shortType(row.type), row.days]) : []}
              empty={insights ? "Approved leave appears here." : "Loading..."}
            >
              <RankedBars rows={byType.map((row) => ({ key: row.type, name: shortType(row.type), value: row.days, alert: row.type === "UNPAID" }))} />
            </ChartCard>
          </div>
        </>
      )}

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title="Request leave"
        footer={
          <>
            <button className="btn-outline" onClick={() => setForm(null)}>Close</button>
            <button className="btn-primary" type="submit" form="leave-form" disabled={saving}>Submit request</button>
          </>
        }
      >
        {form && (
          <form id="leave-form" onSubmit={submitRequest} className="space-y-4">
            <div>
              <label className="label" htmlFor="leave-employee">Employee</label>
              <EmployeeSelect id="leave-employee" value={form.employee} onChange={(employee) => setForm({ ...form, employee })} />
            </div>
            <div>
              <label className="label" htmlFor="leave-type">Leave type</label>
              <select id="leave-type" className="input" value={form.type} onChange={set("type")}>
                {LEAVE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
              <BalanceLine balance={balance} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="leave-start">Start date</label>
                <input id="leave-start" type="date" className="input" required value={form.startDate} onChange={set("startDate")} />
              </div>
              <div>
                <label className="label" htmlFor="leave-end">End date</label>
                <input id="leave-end" type="date" className="input" required min={form.startDate} value={form.endDate} onChange={set("endDate")} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="leave-reason">Reason</label>
              <textarea id="leave-reason" className="input" rows={3} required maxLength={500} value={form.reason} onChange={set("reason")} />
            </div>
            <Notice>{formError}</Notice>
          </form>
        )}
      </Modal>

      <Modal
        open={!!decision}
        onClose={() => setDecision(null)}
        title={`${verb} this leave?`}
        footer={
          <>
            <button className="btn-outline" onClick={() => setDecision(null)}>Go back</button>
            <button className={decision?.action === "APPROVED" ? "btn-primary" : "btn-danger"} type="submit" form="decision-form" disabled={saving}>
              {verb} leave
            </button>
          </>
        }
      >
        {decision && (
          <form id="decision-form" onSubmit={submitDecision} className="space-y-4 text-sm text-ink-600 dark:text-ink-300">
            <p>
              {decision.leave.employeeName}: {typeLabel(decision.leave.type)},{" "}
              {formatDay(decision.leave.startDate)} – {formatDay(decision.leave.endDate)}
            </p>
            {decision.action === "APPROVED" && decision.leave.type !== "UNPAID" && (
              <div>
                <BalanceLine balance={balance} deciding />
                <label className="mt-3 flex items-center gap-2 text-ink-700 dark:text-ink-200">
                  <input type="checkbox" checked={asUnpaid} onChange={(e) => setAsUnpaid(e.target.checked)} />
                  Approve as unpaid leave
                </label>
              </div>
            )}
            {decision.action !== "CANCELLED" && (
              <div>
                <label className="label" htmlFor="leave-remarks">
                  Remarks{decision.action === "REJECTED" ? "" : " (optional)"}
                </label>
                <textarea id="leave-remarks" className="input" rows={2} maxLength={500} required={decision.action === "REJECTED"} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
              </div>
            )}
            <Notice>{formError}</Notice>
          </form>
        )}
      </Modal>
    </div>
  );
}
