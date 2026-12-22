import { useState } from "react";
import PageHeader from "../components/ui/PageHeader";
import api from "../api/axios";
import { useAuth, ROLES } from "../context/AuthContext";
import useApi from "../hooks/useApi";
import Badge from "../components/ui/Badge";
import EmployeeSelect from "../components/ui/EmployeeSelect";
import Modal from "../components/ui/Modal";
import Notice from "../components/ui/Notice";
import { companyName } from "../data/companies";
import { errorMessage, formatDay, titleCase, todayStr } from "../utils/format";

const LEAVE_TYPES = [
  { value: "EARNED", label: "Earned leave" },
  { value: "SICK", label: "Sick leave" },
  { value: "CASUAL", label: "Casual leave" },
  { value: "UNPAID", label: "Unpaid leave" },
];
const typeLabel = (value) => LEAVE_TYPES.find((t) => t.value === value)?.label || value;

const emptyForm = () => ({
  employee: "",
  type: "EARNED",
  startDate: todayStr(),
  endDate: todayStr(),
  reason: "",
});

export default function Leaves() {
  const { user } = useAuth();
  const isHQ = user.role !== ROLES.HR;

  const [status, setStatus] = useState("");
  const { data, error, loading, reload } = useApi(`/leaves${status ? `?status=${status}` : ""}`);
  const leaves = data?.leaves || [];

  const [form, setForm] = useState(null);
  const [decision, setDecision] = useState(null); // { leave, action }
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");

  const save = async (request, done) => {
    try {
      setSaving(true);
      setFormError("");
      const response = await request();
      setSuccess(response.data.message);
      done();
      await reload();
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
          : api.patch(`/leaves/${leave._id}/review`, { status: action, remarks }),
      () => setDecision(null)
    );
  };

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const verb = { APPROVED: "Approve", REJECTED: "Reject", CANCELLED: "Cancel" }[decision?.action];

  return (
    <div className="space-y-6">
      <PageHeader title="Leaves" subtitle="Request, approve and track employee leave.">
        <select
          className="input max-w-[180px]"
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          {["PENDING", "APPROVED", "REJECTED", "CANCELLED"].map((s) => (
            <option key={s} value={s}>{titleCase(s)}</option>
          ))}
        </select>
        <button
          className="btn-primary"
          onClick={() => {
            setFormError("");
            setSuccess("");
            setForm(emptyForm());
          }}
        >
          + Request leave
        </button>
      </PageHeader>

      <Notice>{error}</Notice>
      <Notice type="success">{success}</Notice>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="table-head">
              <th className="p-4 font-medium">Employee</th>
              <th className="p-4 font-medium">Type</th>
              <th className="p-4 font-medium">Dates</th>
              <th className="p-4 font-medium">Reason</th>
              <th className="p-4 font-medium">Status</th>
              <th className="p-4 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {leaves.map((leave) => {
              const pending = leave.status === "PENDING";
              const canCancel = pending || (isHQ && leave.status === "APPROVED");
              return (
                <tr key={leave._id} className="table-row">
                  <td className="p-4">
                    <p className="font-medium text-ink-800 dark:text-ink-100">{leave.employeeName}</p>
                    <p className="text-xs text-ink-400">
                      {leave.employeeId} · {companyName(leave.company)} · {leave.clientSite}
                    </p>
                  </td>
                  <td className="p-4">{typeLabel(leave.type)}</td>
                  <td className="p-4">
                    {formatDay(leave.startDate)}
                    {leave.endDate !== leave.startDate && ` – ${formatDay(leave.endDate)}`}
                    <p className="text-xs text-ink-400">{leave.days} day{leave.days === 1 ? "" : "s"}</p>
                  </td>
                  <td className="max-w-[220px] p-4">
                    <p className="truncate" title={leave.reason}>{leave.reason}</p>
                    {leave.reviewRemarks && (
                      <p className="truncate text-xs text-ink-400" title={leave.reviewRemarks}>
                        Remarks: {leave.reviewRemarks}
                      </p>
                    )}
                  </td>
                  <td className="p-4"><Badge status={titleCase(leave.status)} /></td>
                  <td className="p-4">
                    <div className="flex justify-end gap-2">
                      {isHQ && pending && (
                        <>
                          <button className="btn-ghost !px-2 !py-1 text-xs !text-brand-700 dark:!text-brand-400" onClick={() => openDecision(leave, "APPROVED")}>Approve</button>
                          <button className="btn-ghost !px-2 !py-1 text-xs !text-red-600 dark:!text-red-400" onClick={() => openDecision(leave, "REJECTED")}>Reject</button>
                        </>
                      )}
                      {canCancel && (
                        <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => openDecision(leave, "CANCELLED")}>Cancel</button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {leaves.length === 0 && !error && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-ink-400">
                  {loading ? "Loading..." : "No leave requests found."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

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
