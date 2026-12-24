
import { useCallback, useEffect, useMemo, useState } from "react";
import PageHeader from "../components/ui/PageHeader";
import Notice from "../components/ui/Notice";
import StatCard from "../components/ui/StatCard";
import Badge from "../components/ui/Badge";
import Modal from "../components/ui/Modal";
import { errorMessage, formatDay, todayStr } from "../utils/format";
import api from "../api/axios";
import { companyName } from "../data/companies";

const ATTENDANCE_STATUSES = [
  { value: "PRESENT", label: "Present" },
  { value: "ABSENT", label: "Absent" },
  { value: "HALF_DAY", label: "Half Day" },
  { value: "LEAVE", label: "Leave" },
  { value: "WEEKLY_OFF", label: "Weekly Off" },
];

const FILTER_OPTIONS = [
  { value: "ALL", label: "All Employees" },
  { value: "PENDING", label: "Pending" },
  ...ATTENDANCE_STATUSES,
];

const getEmployeeId = (record) => {
  if (record.employee && typeof record.employee === "object") {
    return record.employee._id;
  }

  return record.employee;
};

const statusLabel = (status) => {
  if (status === "PENDING") return "Pending";
  return (
    ATTENDANCE_STATUSES.find((item) => item.value === status)?.label || status
  );
};

// Guards on night duty check out the next morning.
const isNextDay = (checkIn, checkOut) => Boolean(checkIn && checkOut) && checkOut < checkIn;

const NextDay = ({ show }) =>
  show ? <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">Next day</p> : null;

export default function Attendance() {
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [employees, setEmployees] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [selectedEmployees, setSelectedEmployees] = useState([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [bulkStatus, setBulkStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [onLeave, setOnLeave] = useState(() => new Set());
  const [editing, setEditing] = useState(null); // the record being corrected
  const [editError, setEditError] = useState("");
  const [corrected, setCorrected] = useState("");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      setResult(null);
      setCorrected("");
      setDrafts({});
      setSelectedEmployees([]);

      const [rosterResponse, attendanceResponse, leaveResponse, policyResponse] = await Promise.all([
        api.get("/employees/attendance-roster"),
        api.get("/attendance", {
          params: { attendanceDate: selectedDate },
        }),
        api.get("/leaves", {
          params: { status: "APPROVED", date: selectedDate },
        }),
        api.get("/policy"),
      ]);
      const roster = rosterResponse.data.employees || [];
      const isWeeklyOff =
        policyResponse.data.policy.weeklyOffDay === new Date(`${selectedDate}T00:00:00`).getDay();
      const leaveIds = (leaveResponse.data.leaves || []).map((leave) =>
        String(leave.employee)
      );

      // The weekly off and approved leave are filled in; HR still checks and submits.
      setOnLeave(new Set(leaveIds));
      setDrafts({
        ...(isWeeklyOff &&
          Object.fromEntries(roster.map(({ _id }) => [String(_id), { status: "WEEKLY_OFF" }]))),
        ...Object.fromEntries(leaveIds.map((id) => [id, { status: "LEAVE" }])),
      });

      setEmployees(roster);
      setAttendance(attendanceResponse.data.attendance || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load attendance records. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const markedEmployees = useMemo(() => {
    const map = new Map();

    attendance.forEach((record) => {
      const employeeId = getEmployeeId(record);
      if (employeeId) {
        map.set(String(employeeId), record);
      }
    });

    return map;
  }, [attendance]);

  const getEffectiveStatus = (employee) => {
    const id = String(employee._id);
    const existing = markedEmployees.get(id);

    if (existing) return existing.status;
    if (drafts[id]?.status) return drafts[id].status;

    return "PENDING";
  };

  const visibleEmployees = useMemo(() => {
    return employees.filter((employee) => {
      if (statusFilter === "ALL") return true;

      const id = String(employee._id);
      const existing = markedEmployees.get(id);
      const currentStatus = existing?.status || drafts[id]?.status || "PENDING";

      return currentStatus === statusFilter;
    });
  }, [employees, attendance, drafts, statusFilter, markedEmployees]);

  const pendingCount = employees.filter(
    (employee) => !markedEmployees.has(String(employee._id))
  ).length;

  const selectedCount = employees.filter(({ _id }) => {
    const id = String(_id);
    return !markedEmployees.has(id) && drafts[id]?.status;
  }).length;

  const selectedVisibleEmployees = visibleEmployees.filter((employee) =>
    selectedEmployees.includes(String(employee._id))
  );

  const updateDraft = (employeeId, field, value) => {
    setDrafts((previous) => ({
      ...previous,
      [employeeId]: {
        ...previous[employeeId],
        [field]: value,
      },
    }));
  };

  const toggleEmployee = (employeeId) => {
    setSelectedEmployees((previous) =>
      previous.includes(employeeId)
        ? previous.filter((id) => id !== employeeId)
        : [...previous, employeeId]
    );
  };

  const toggleSelectAll = () => {
    const selectableIds = visibleEmployees
      .filter((employee) => !markedEmployees.has(String(employee._id)))
      .map((employee) => String(employee._id));

    const allSelected =
      selectableIds.length > 0 &&
      selectableIds.every((id) => selectedEmployees.includes(id));

    if (allSelected) {
      setSelectedEmployees((previous) =>
        previous.filter((id) => !selectableIds.includes(id))
      );
    } else {
      setSelectedEmployees((previous) =>
        [...new Set([...previous, ...selectableIds])]
      );
    }
  };

  const applyBulkStatus = () => {
    if (!bulkStatus) {
      setError("Please select a status to apply.");
      return;
    }

    if (selectedEmployees.length === 0) {
      setError("Please select at least one employee.");
      return;
    }

    setError("");

    setDrafts((previous) => {
      const updated = { ...previous };

      selectedEmployees.forEach((id) => {
        if (!markedEmployees.has(id)) {
          updated[id] = {
            ...updated[id],
            status: bulkStatus,
          };
        }
      });

      return updated;
    });

    setSelectedEmployees([]);
    setBulkStatus("");
  };

  const handleSubmit = async () => {
    const records = employees
      .filter((employee) => {
        const alreadyMarked = markedEmployees.has(String(employee._id));
        const hasStatus = drafts[String(employee._id)]?.status;

        return !alreadyMarked && hasStatus;
      })
      .map((employee) => {
        const draft = drafts[String(employee._id)];

        return {
          employee: employee._id,
          status: draft.status,
          checkIn: draft.checkIn || "",
          checkOut: draft.checkOut || "",
          remarks: draft.remarks || "",
        };
      });

    if (!records.length) {
      setError("Please select an attendance status for at least one employee.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setResult(null);

      const response = await api.post("/attendance/bulk", {
        attendanceDate: selectedDate,
        records,
      });

      await loadData();
      setResult(response.data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to submit attendance. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const saveCorrection = async (event) => {
    event.preventDefault();

    try {
      setSubmitting(true);
      setEditError("");

      await api.put(`/attendance/${editing._id}`, {
        status: editing.status,
        checkIn: editing.checkIn,
        checkOut: editing.checkOut,
        remarks: editing.remarks,
        reason: editing.reason,
      });

      setEditing(null);
      await loadData();
      setCorrected(`Attendance of ${editing.employeeName} corrected.`);
    } catch (err) {
      setEditError(errorMessage(err, "Could not save the correction. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const allVisibleSelected =
    visibleEmployees.filter(
      (employee) => !markedEmployees.has(String(employee._id))
    ).length > 0 &&
    visibleEmployees
      .filter((employee) => !markedEmployees.has(String(employee._id)))
      .every((employee) =>
        selectedEmployees.includes(String(employee._id))
      );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance"
        subtitle="Filter employees, select multiple employees and mark attendance."
      >
          <input
            type="date"
            aria-label="Attendance date"
            className="input !w-auto"
            value={selectedDate}
            max={todayStr()}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
          />

          <button
            type="button"
            className="btn-outline"
            onClick={loadData}
            disabled={loading}
          >
            Refresh
          </button>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Total Employees" value={employees.length} icon="users" />
        <StatCard label="Attendance Marked" value={attendance.length} icon="check" accent="green" />
        <StatCard label="Pending Attendance" value={pendingCount} icon="clock" accent="orange" />
      </div>

      <Notice>{error}</Notice>
      <Notice type="success">{corrected}</Notice>

      {result && (
        <Notice type="success">
          <p className="font-semibold">Attendance submission response</p>
          <div className="mt-2 flex flex-wrap gap-5">
            <span>Submitted: {result.totalSubmitted ?? 0}</span>
            <span>Created: {result.createdCount ?? 0}</span>
            <span>Failed: {result.failedCount ?? 0}</span>
          </div>
          {result.failedRecords?.length > 0 && (
            <div className="mt-3">
              {result.failedRecords.map((item, index) => (
                <p key={index}>
                  {item.employeeName || "Employee"}:{" "}
                  {item.message || item.reason || "Could not save"}
                </p>
              ))}
            </div>
          )}
        </Notice>
      )}

      <div className="card p-5">
  <div className="flex flex-wrap items-center justify-between gap-4">
    <div>
      <h2 className="card-title">
        Attendance Status Filter
      </h2>
      <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">
        Filter employees by their attendance status.
      </p>
    </div>

    <div className="w-full sm:w-64">
      <label className="mb-2 block text-xs font-medium text-ink-500 dark:text-ink-400">
        Select Attendance Status
      </label>

      <select
        className="input w-full"
        value={statusFilter}
        onChange={(e) => setStatusFilter(e.target.value)}
      >
        {FILTER_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  </div>

  <div className="mt-4 text-sm text-ink-500 dark:text-ink-400">
    Showing{" "}
    <span className="font-semibold text-ink-900 dark:text-white">
      {visibleEmployees.length}
    </span>{" "}
    of {employees.length} employees
  </div>
</div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 p-5 dark:border-ink-800">
          <div>
            <h2 className="card-title">
              Daily Employee Attendance
            </h2>
            <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">
              Date: {formatDay(selectedDate)}
            </p>
          </div>

          <span className="rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">
            {selectedCount} ready to submit
          </span>
        </div>

        {loading ? (
          <div className="p-10 text-center text-ink-500">
            Loading attendance...
          </div>
        ) : employees.length === 0 ? (
          <div className="p-10 text-center text-ink-500">
            No approved active employees found in your assigned scope.
          </div>
        ) : (
          <>
            <div className="space-y-4 border-b border-ink-100 p-5 dark:border-ink-800">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm text-ink-700 dark:text-ink-300">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                  />
                  Select all unmarked employees shown
                </label>

                <span className="text-sm text-ink-500">
                  {selectedEmployees.length} selected
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <select
                  className="input max-w-[220px]"
                  value={bulkStatus}
                  onChange={(e) => setBulkStatus(e.target.value)}
                >
                  <option value="">Apply status to selected...</option>
                  {ATTENDANCE_STATUSES.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className="btn-outline"
                  onClick={applyBulkStatus}
                  disabled={
                    selectedEmployees.length === 0 || !bulkStatus
                  }
                >
                  Apply to Selected
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1100px] text-sm">
                <thead>
                  <tr className="table-head">
                    <th className="p-4 font-medium">Select</th>
                    <th className="p-4 font-medium">Employee</th>
                    <th className="p-4 font-medium">Company / Site</th>
                    <th className="p-4 font-medium">Status</th>
                    <th className="p-4 font-medium">Check In</th>
                    <th className="p-4 font-medium">Check Out</th>
                    <th className="p-4 font-medium">Remarks</th>
                    <th className="sticky right-0 bg-[#0C007E] p-4 text-right font-medium dark:bg-brand-800">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {visibleEmployees.map((employee) => {
                    const id = String(employee._id);
                    const existing = markedEmployees.get(id);
                    const draft = drafts[id] || {};

                    return (
                      <tr
                        key={id}
                        className="table-row"
                      >
                        <td className="p-4">
                          <input
                            type="checkbox"
                            checked={selectedEmployees.includes(id)}
                            disabled={!!existing}
                            onChange={() => toggleEmployee(id)}
                          />
                        </td>

                        <td className="p-4">
                          <p className="font-medium text-ink-900 dark:text-white">
                            {employee.personalDetails?.name || "—"}
                          </p>
                          <p className="mt-1 text-xs text-ink-500">
                            {employee.employeeId || "—"}
                          </p>
                        </td>

                        <td className="p-4">
                          <p className="text-ink-800 dark:text-ink-200">
                            {companyName(employee.employmentDetails?.company)}
                          </p>
                          <p className="mt-1 text-xs text-ink-500">
                            {employee.employmentDetails?.clientSite || "—"}
                          </p>
                        </td>

                        <td className="p-4">
                          {existing ? (
                            <Badge status={statusLabel(existing.status)} />
                          ) : (
                            <select
                              className="input min-w-[145px]"
                              value={draft.status || ""}
                              onChange={(e) =>
                                updateDraft(id, "status", e.target.value)
                              }
                            >
                              <option value="">Select status</option>
                              {ATTENDANCE_STATUSES.map((status) => (
                                <option
                                  key={status.value}
                                  value={status.value}
                                >
                                  {status.label}
                                </option>
                              ))}
                            </select>
                          )}
                          {onLeave.has(id) && (
                            <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
                              Approved leave
                            </p>
                          )}
                        </td>

                        <td className="p-4">
                          {existing ? (
                            existing.checkIn || "—"
                          ) : (
                            <input
                              type="time"
                              className="input min-w-[115px]"
                              value={draft.checkIn || ""}
                              onChange={(e) =>
                                updateDraft(id, "checkIn", e.target.value)
                              }
                            />
                          )}
                        </td>

                        <td className="p-4">
                          {existing ? (
                            existing.checkOut || "—"
                          ) : (
                            <input
                              type="time"
                              className="input min-w-[115px]"
                              value={draft.checkOut || ""}
                              onChange={(e) =>
                                updateDraft(id, "checkOut", e.target.value)
                              }
                            />
                          )}
                          <NextDay
                            show={
                              existing
                                ? isNextDay(existing.checkIn, existing.checkOut)
                                : isNextDay(draft.checkIn, draft.checkOut)
                            }
                          />
                        </td>

                        <td className="p-4">
                          {existing ? (
                            existing.remarks || "—"
                          ) : (
                            <input
                              type="text"
                              className="input min-w-[160px]"
                              placeholder="Optional remarks"
                              value={draft.remarks || ""}
                              onChange={(e) =>
                                updateDraft(id, "remarks", e.target.value)
                              }
                            />
                          )}
                        </td>

                        {/* Stays in view when the table is wider than the screen */}
                        <td className="sticky right-0 border-l border-ink-100 bg-white p-4 text-right dark:border-ink-800 dark:bg-ink-900">
                          {existing && (
                            <button
                              type="button"
                              className="btn-outline !px-3 !py-1.5 text-xs"
                              aria-label={`Correct attendance of ${existing.employeeName}`}
                              onClick={() => {
                                setEditError("");
                                setEditing({ ...existing, reason: "" });
                              }}
                            >
                              Correct
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {visibleEmployees.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="p-8 text-center text-ink-500"
                      >
                        No employees found for this status.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 p-5 dark:border-ink-800">
              <p className="text-sm text-ink-500 dark:text-ink-400">
                Already marked: {attendance.length} · Pending: {pendingCount}
              </p>

              <button
                type="button"
                className="btn-primary"
                onClick={handleSubmit}
                disabled={submitting || selectedCount === 0}
              >
                {submitting ? "Submitting..." : "Submit Attendance"}
              </button>
            </div>
          </>
        )}
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title="Correct attendance"
        subtitle={editing ? `${editing.employeeName} · ${formatDay(editing.attendanceDate)}` : ""}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button type="submit" form="attendance-form" className="btn-primary" disabled={submitting}>
              {submitting ? "Saving..." : "Save correction"}
            </button>
          </>
        }
      >
        {editing && (
          <form id="attendance-form" onSubmit={saveCorrection} className="space-y-4">
            <div>
              <label className="label" htmlFor="edit-status">Status</label>
              <select
                id="edit-status"
                className="input"
                value={editing.status}
                onChange={(e) => setEditing({ ...editing, status: e.target.value })}
              >
                {ATTENDANCE_STATUSES.map((status) => (
                  <option key={status.value} value={status.value}>{status.label}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[["checkIn", "Check in"], ["checkOut", "Check out"]].map(([key, label]) => (
                <div key={key}>
                  <label className="label" htmlFor={`edit-${key}`}>{label}</label>
                  <input
                    id={`edit-${key}`}
                    type="time"
                    className="input"
                    value={editing[key]}
                    onChange={(e) => setEditing({ ...editing, [key]: e.target.value })}
                  />
                  {key === "checkOut" && (
                    <NextDay show={isNextDay(editing.checkIn, editing.checkOut)} />
                  )}
                </div>
              ))}
            </div>
            <div>
              <label className="label" htmlFor="edit-remarks">Remarks</label>
              <input
                id="edit-remarks"
                className="input"
                value={editing.remarks}
                onChange={(e) => setEditing({ ...editing, remarks: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="edit-reason">Reason for the correction *</label>
              <input
                id="edit-reason"
                className="input"
                required
                value={editing.reason}
                onChange={(e) => setEditing({ ...editing, reason: e.target.value })}
              />
              <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
                Kept on record with your name and the old values.
              </p>
            </div>
            <Notice>{editError}</Notice>
          </form>
        )}
      </Modal>
    </div>
  );
}
