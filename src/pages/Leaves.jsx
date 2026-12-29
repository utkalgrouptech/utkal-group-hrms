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
import { isHQ as checkHQ, useAuth } from "../context/AuthContext";
import useApi from "../hooks/useApi";
import useWhatsApp from "../hooks/useWhatsApp";
import { downloadFile } from "../utils/download";
import { errorMessage, formatDay, fullMonth, plural, shortDay, shortMonth, todayStr } from "../utils/format";

const PAGE_SIZE = 20;
const PROOF_TYPES = ".pdf,.jpg,.jpeg,.png";

const LEAVE_TYPES = [
  { value: "EARNED", label: "Earned leave" },
  { value: "SICK", label: "Sick leave" },
  { value: "CASUAL", label: "Casual leave" },
  { value: "UNPAID", label: "Leave Without Pay" },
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
  halfDay: false,
  reason: "",
  contactPhone: "",
  coveredBy: "",
  proof: null, // a photo or PDF, sent after the request is saved
});
const daysText = (leave) => (leave.halfDay ? "Half day" : plural(leave.days, "day"));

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
  const isHQ = checkHQ(user);

  const [tab, setTab] = useState("requests");
  const [status, setStatus] = useState("PENDING");
  const [company, setCompany] = useState("");
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ ...(status && { status }), ...(company && { company }) });
  const { data, error, loading, reload } = useApi(`/leaves?${query}`);
  const { data: insights, error: insightsError, reload: reloadInsights } = useApi(
    `/insights/leaves${company ? `?company=${company}` : ""}`
  );
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const all = data?.leaves || [];
  const leaves = all.filter((item) =>
    [item.employeeName, item.employeeId, item.clientSite, item.reason].some((text) => String(text || "").toLowerCase().includes(term))
  );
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
  const [decided, setDecided] = useState(null); // the leave just decided, to tell the employee
  const [problem, setProblem] = useState("");
  const whatsapp = useWhatsApp(reload);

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
      setDecided(null);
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
    const { proof, ...values } = form;
    save(async () => {
      const response = await api.post("/leaves", { ...values, endDate: values.halfDay ? values.startDate : values.endDate });
      if (!proof) return response;
      try {
        await sendProof(response.data.leave._id, proof);
      } catch (err) {
        setProblem(`The leave request is saved, but the document is not: ${errorMessage(err, "please add it again")}`);
      }
      return response;
    }, () => setForm(null));
  };

  const sendProof = (id, file) => {
    const body = new FormData();
    body.append("proof", file);
    return api.post(`/leaves/${id}/proof`, body);
  };
  const addProof = async (item, file) => {
    if (!file) return;
    try {
      setProblem("");
      setSuccess("");
      setSuccess((await sendProof(item._id, file)).data.message);
      await reload();
    } catch (err) {
      setProblem(errorMessage(err, "Could not save the document."));
    }
  };
  const download = async (path, name) => {
    try {
      setProblem("");
      await downloadFile(path, name);
    } catch (err) {
      setProblem(err.message);
    }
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
          ? api.patch(`/leaves/${leave._id}/cancel`, { reason: remarks })
          : api.patch(`/leaves/${leave._id}/review`, { status: action, remarks, asUnpaid }),
      () => {
        setDecision(null);
        // A waiting request that is withdrawn needs no message
        if (action !== "CANCELLED" || leave.status === "APPROVED") setDecided(leave);
      }
    );
  };

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const verb = { APPROVED: "Approve", REJECTED: "Reject", CANCELLED: "Cancel" }[decision?.action];

  // The employee is told why, so it is written down
  const needsReason =
    decision?.action === "REJECTED" || (decision?.action === "CANCELLED" && decision.leave.status === "APPROVED");

  const year = todayStr().slice(0, 4);
  const byType = insights?.byType || [];

  return (
    <div className="space-y-5">
      <PageHeader title="Leaves" subtitle={isHQ ? "Decide requests and see who is away." : "Decide what employees ask, enter leave for them, and see who is away."}>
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

      <Notice>{error || insightsError || problem}</Notice>
      <Notice type="success">
        {success && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{success}</span>
            {decided && (
              <button type="button" className="btn-good btn-small" disabled={whatsapp.busy} onClick={() => { whatsapp.send({ type: "LEAVE", id: decided._id }); setDecided(null); }}>
                <Icon name="chat" size={16} /> Tell {decided.employeeName} on WhatsApp
              </button>
            )}
          </div>
        )}
      </Notice>

      {tab === "balances" && <LeaveBalances />}

      {tab === "requests" && (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard
              label="Waiting for you"
              value={insights?.waiting}
              note={
                insights &&
                (insights.waitingElsewhere
                  ? `${insights.waitingElsewhere} more with ${isHQ ? "Site HR" : "HQ"}`
                  : insights.waiting
                    ? insights.oldestWaiting ? `Oldest is ${plural(insights.oldestWaiting, "day")}` : "All asked today"
                    : "Nothing to decide")
              }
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
            <StatCard label="Leave Without Pay" value={insights?.unpaidDays} note={`Days in ${year}`} icon="wallet" />
          </div>

          {insights && (
            <LeaveTimeline start={insights.window.start} end={insights.window.end} away={insights.away} typeName={(type) => (type === "UNPAID" ? "LWP" : shortType(type))} />
          )}

          <Panel
            flush
            title={status ? `Requests ${STATUSES[status][0].toLowerCase()}` : "All requests"}
            subtitle={data && (status === "PENDING" && isHQ ? `${leaves.length} to decide` : plural(leaves.length, "request"))}
            action={
              <div className="flex w-full flex-wrap items-end gap-2.5 sm:w-auto">
                <FormField label="Search" type="search" className="min-w-0 flex-1 sm:w-52" placeholder="Name, ID, site or reason" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
                <FormField label="Status" className="w-[150px]" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
                  <option value="">All</option>
                  {Object.entries(STATUSES).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
                </FormField>
              </div>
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
                    {status === "PENDING" && <th className="whitespace-nowrap px-3 py-3">Also away</th>}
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
                            <p className="text-xs text-ink-500 dark:text-ink-300">{shortType(leave.type)}{leave.proof?.name ? " · document added" : ""}</p>
                          </td>
                        <td className="whitespace-nowrap px-3 py-2.5">{daysText(leave)}</td>
                        <td className="max-w-[200px] px-3 py-2.5">
                          <p className="truncate" title={leave.reason}>{leave.reason}</p>
                          {leave.reviewRemarks && (
                            <p className="truncate text-xs text-ink-500 dark:text-ink-300" title={leave.reviewRemarks}>{leave.reviewedBy?.name || "HQ"}: {leave.reviewRemarks}</p>
                          )}
                          {leave.cancelReason && (
                            <p className="truncate text-xs text-ink-500 dark:text-ink-300" title={leave.cancelReason}>Cancelled: {leave.cancelReason}</p>
                          )}
                          {pending && (leave.askedByEmployee || isHQ) && (
                            <p className="truncate text-xs text-ink-500 dark:text-ink-300">
                              {leave.askedByEmployee ? "Asked by the employee" : leave.fromAttendance ? `Half day marked by ${leave.requestedBy?.name || "HR"}` : `Entered by ${leave.requestedBy?.name || "HR"}`}
                              {isHQ && leave.waitsFor === "SITE_HR" ? ", with Site HR" : ""}
                            </p>
                          )}
                          {pending && leave.coveredBy && <p className="truncate text-xs text-ink-500 dark:text-ink-300">Covered by {leave.coveredBy}</p>}
                        </td>
                        <td className="px-3 py-2.5">
                          {status !== "PENDING" ? (
                            <Pill tone={tone}>{label}</Pill>
                          ) : leave.type === "UNPAID" ? (
                            <Pill>Without pay</Pill>
                          ) : extra ? (
                            <Pill tone={extra.leftAfter < 0 ? "red" : extra.leftAfter <= 1 ? "orange" : "green"}>
                              {extra.leftAfter < 0 ? `${plural(-extra.leftAfter, "day")} over` : `${plural(extra.leftAfter, "day")} left`}
                            </Pill>
                          ) : "—"}
                        </td>
                        {status === "PENDING" && (
                          <td data-label="Also away" className="whitespace-nowrap px-3 py-2.5" title="People of the same site who are away on these days">
                            {!extra ? "—" : extra.othersAway ? plural(extra.othersAway, "person", "people") : "No one"}
                          </td>
                        )}
                        <td className="row-actions px-5 py-2.5">
                          <div className="flex items-center justify-end gap-2">
                            {pending && (isHQ || leave.askedByEmployee) && (
                              <>
                                <button type="button" className="btn-good" aria-label={`Approve leave of ${leave.employeeName}`} onClick={() => openDecision(leave, "APPROVED")}>Approve</button>
                                <button type="button" className="btn-bad" aria-label={`Reject leave of ${leave.employeeName}`} onClick={() => openDecision(leave, "REJECTED")}>Reject</button>
                              </>
                            )}
                            {pending && !isHQ && !leave.askedByEmployee && <span className="whitespace-nowrap text-[13px] text-ink-500 dark:text-ink-300">With HQ</span>}
                            {!pending && (
                              <button
                                type="button"
                                className={leave.messagedAt ? "btn-ghost !px-2.5" : "btn-soft !px-2.5"}
                                disabled={whatsapp.busy}
                                aria-label={`Tell ${leave.employeeName} on WhatsApp${leave.messagedAt ? " again" : ""}`}
                                title={leave.messagedAt ? "WhatsApp was opened for this leave before" : "Opens WhatsApp with the decision"}
                                onClick={() => whatsapp.send({ type: "LEAVE", id: leave._id })}
                              >
                                <Icon name={leave.messagedAt ? "tick" : "chat"} size={16} /> {leave.messagedAt ? "Send again" : "WhatsApp"}
                              </button>
                            )}
                            <ActionMenu
                              label={`More for the leave of ${leave.employeeName}`}
                              items={[
                                { label: "Leave form (PDF)", icon: "download", onClick: () => download(`/leaves/${leave._id}/pdf`, `Leave ${leave.employeeName} ${leave.startDate}.pdf`) },
                                leave.proof?.name && { label: "Open document", icon: "file", onClick: () => download(`/leaves/${leave._id}/proof`, leave.proof.name) },
                                ["PENDING", "APPROVED"].includes(leave.status) && {
                                  label: leave.proof?.name ? "Replace document" : "Add document",
                                  icon: "plus",
                                  onClick: () => {
                                    const input = Object.assign(document.createElement("input"), { type: "file", accept: PROOF_TYPES });
                                    input.onchange = () => addProof(leave, input.files[0]);
                                    input.click();
                                  },
                                },
                                (pending || (isHQ && leave.status === "APPROVED")) && { label: "Cancel leave", icon: "close", danger: true, onClick: () => openDecision(leave, "CANCELLED") },
                              ]}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {leaves.length === 0 && !error && (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-ink-500 dark:text-ink-300">
                        {loading ? "Loading..." : all.length ? "Nothing matches." : status === "PENDING" ? "No requests are waiting." : "No leave requests found."}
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
              columns={["Month", "Paid", "Without pay"]}
              rows={(insights?.months || []).some((row) => row.paid || row.unpaid) ? insights.months.map((row) => [fullMonth(row.month), row.paid, row.unpaid]) : []}
              empty={insights ? "Approved leave appears here." : "Loading..."}
            >
              <ColumnChart
                data={insights?.months}
                series={[["paid", "Paid"], ["unpaid", "Without pay"]]}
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
        wide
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
            <label className="flex min-h-10 items-center gap-2.5 text-sm text-ink-700 dark:text-ink-200">
              <input type="checkbox" checked={form.halfDay} onChange={(e) => setForm({ ...form, halfDay: e.target.checked })} />
              Only half a day
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="leave-start">{form.halfDay ? "Date" : "Start date"}</label>
                <input id="leave-start" type="date" className="input" required value={form.startDate} onChange={set("startDate")} />
              </div>
              {!form.halfDay && (
                <div>
                  <label className="label" htmlFor="leave-end">End date</label>
                  <input id="leave-end" type="date" className="input" required min={form.startDate} value={form.endDate} onChange={set("endDate")} />
                </div>
              )}
            </div>
            <div>
              <label className="label" htmlFor="leave-reason">Reason</label>
              <textarea id="leave-reason" className="input" rows={3} required maxLength={500} value={form.reason} onChange={set("reason")} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Phone while away (optional)" type="tel" maxLength={20} value={form.contactPhone} onChange={set("contactPhone")} />
              <FormField label="Work covered by (optional)" maxLength={120} value={form.coveredBy} onChange={set("coveredBy")} />
            </div>
            <FormField
              label={form.type === "SICK" ? "Medical certificate (optional)" : "Document (optional)"}
              type="file"
              accept={PROOF_TYPES}
              hint="Photo or PDF"
              onChange={(e) => setForm({ ...form, proof: e.target.files[0] || null })}
            />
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
              {decision.leave.startDate === decision.leave.endDate
                ? formatDay(decision.leave.startDate)
                : `${formatDay(decision.leave.startDate)} – ${formatDay(decision.leave.endDate)}`}{" "}
              ({daysText(decision.leave).toLowerCase()})
            </p>
            {decision.leave.coveredBy && <p>Work covered by {decision.leave.coveredBy}</p>}
            {decision.leave.proof?.name && (
              <button type="button" className="btn-outline btn-small" onClick={() => download(`/leaves/${decision.leave._id}/proof`, decision.leave.proof.name)}>
                <Icon name="file" size={16} /> Open document
              </button>
            )}
            {decision.action === "APPROVED" && decision.leave.type !== "UNPAID" && (
              <div>
                <BalanceLine balance={balance} deciding />
                <label className="mt-3 flex items-center gap-2 text-ink-700 dark:text-ink-200">
                  <input type="checkbox" checked={asUnpaid} onChange={(e) => setAsUnpaid(e.target.checked)} />
                  Approve as Leave Without Pay
                </label>
              </div>
            )}
            <div>
              <label className="label" htmlFor="leave-remarks">
                {decision.action === "APPROVED" ? "Remarks" : "Reason"}{needsReason ? "" : " (optional)"}
              </label>
              <textarea id="leave-remarks" className="input" rows={2} maxLength={500} required={needsReason} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </div>
            <Notice>{formError}</Notice>
          </form>
        )}
      </Modal>
      {whatsapp.dialog}
    </div>
  );
}
