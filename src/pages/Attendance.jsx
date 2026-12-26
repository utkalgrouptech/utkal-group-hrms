import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import ChartCard from "../components/charts/ChartCard";
import ColumnChart from "../components/charts/ColumnChart";
import StatusStrip from "../components/StatusStrip";
import ActionMenu from "../components/ui/ActionMenu";
import CompanySelect from "../components/ui/CompanySelect";
import FormField from "../components/ui/FormField";
import Icon from "../components/ui/Icon";
import PageHeader from "../components/ui/PageHeader";
import Notice from "../components/ui/Notice";
import Modal from "../components/ui/Modal";
import Panel from "../components/ui/Panel";
import Person from "../components/ui/Person";
import { isHQ as checkHQ, useAuth } from "../context/AuthContext";
import { ATTENDANCE } from "../data/attendance";
import useApi from "../hooks/useApi";
import { addDays, errorMessage, formatDay, percent, plural, todayStr, weekday } from "../utils/format";
import api from "../api/axios";

const STATUSES = Object.entries(ATTENDANCE).map(([value, status]) => ({ value, ...status }));

const getEmployeeId = (record) => {
  if (record.employee && typeof record.employee === "object") {
    return record.employee._id;
  }

  return record.employee;
};

// Guards on night duty check out the next morning.
const isNextDay = (checkIn, checkOut) => Boolean(checkIn && checkOut) && checkOut < checkIn;

const NextDay = ({ show }) =>
  show ? <p className="mt-1 text-xs text-ink-500 dark:text-ink-300">Next day</p> : null;

// One button for each status. Tapping the chosen one again clears it.
function StatusButtons({ name, value, disabled, onChange }) {
  return (
    <div role="group" aria-label={`Status of ${name}`} className="flex gap-1.5">
      {STATUSES.map((status) => {
        const active = value === status.value;
        return (
          <button
            key={status.value}
            type="button"
            title={status.label}
            aria-label={`${status.label}: ${name}`}
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(active ? "" : status.value)}
            className={`h-11 flex-1 rounded-[9px] border text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 xl:h-9 xl:w-9 xl:flex-none ${
              active
                ? "border-transparent text-white"
                : "border-ink-200 bg-white text-ink-600 enabled:hover:border-brand-400 enabled:hover:bg-brand-50 disabled:opacity-40 dark:border-ink-700 dark:bg-ink-900 dark:text-ink-300 dark:enabled:hover:bg-ink-800"
            }`}
            style={active ? { background: status.value === "WEEKLY_OFF" ? "#58617D" : status.value === "HALF_DAY" ? "#B94F00" : status.color } : undefined}
          >
            {status.letter}
          </button>
        );
      })}
    </div>
  );
}

const COLUMNS = "xl:grid xl:grid-cols-[minmax(200px,1.4fr)_212px_112px_112px_minmax(120px,1fr)_84px] xl:items-center xl:gap-3";

export default function Attendance() {
  const { user } = useAuth();
  const isHQ = checkHQ(user);
  // The dashboard links here with a day and a site
  const [params] = useSearchParams();
  const linkedDate = params.get("date") || "";
  const [selectedDate, setSelectedDate] = useState(
    /^\d{4}-\d{2}-\d{2}$/.test(linkedDate) && linkedDate <= todayStr() ? linkedDate : todayStr()
  );
  const [employees, setEmployees] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [company, setCompany] = useState(params.get("company") || "");
  const [search, setSearch] = useState(params.get("search") || "");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [holiday, setHoliday] = useState("");
  const [touched, setTouched] = useState(false); // something chosen but not submitted
  const [openId, setOpenId] = useState(""); // times and note, unfolded on a phone
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [onLeave, setOnLeave] = useState(() => new Map());
  const [duties, setDuties] = useState({}); // what the duty schedule says for the day
  const [editing, setEditing] = useState(null); // the record being corrected
  const [editError, setEditError] = useState("");
  const [corrected, setCorrected] = useState("");

  const week = useApi(
    `/insights/attendance-week?date=${selectedDate}${company ? `&company=${company}` : ""}`
  );

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      setResult(null);
      setCorrected("");
      setDrafts({});
      setTouched(false);

      const [rosterResponse, attendanceResponse, leaveResponse, policyResponse, holidayResponse, dutyResponse] = await Promise.all([
        api.get("/employees/attendance-roster"),
        api.get("/attendance", {
          params: { attendanceDate: selectedDate },
        }),
        api.get("/leaves", {
          params: { status: "APPROVED", date: selectedDate },
        }),
        api.get("/policy"),
        api.get("/policy/holidays", { params: { date: selectedDate } }),
        api.get("/duties", { params: { start: selectedDate, days: 1 } }),
      ]);
      const roster = rosterResponse.data.employees || [];
      const isWeeklyOff =
        policyResponse.data.policy.weeklyOffDay === new Date(`${selectedDate}T00:00:00`).getDay();
      // Leave that leaves out weekly offs lists the days it uses.
      const leaves = (leaveResponse.data.leaves || []).filter(
        (leave) => !leave.dates?.length || leave.dates.includes(selectedDate)
      );
      const planned = Object.fromEntries(
        dutyResponse.data.people
          .filter((person) => person.duties[selectedDate])
          .map((person) => [String(person.employee), person.duties[selectedDate]])
      );
      setDuties(planned);

      const holidays = holidayResponse.data.holidays;
      const holidayOf = (employee) =>
        holidays.find(
          ({ companies }) => !companies.length || companies.includes(employee.employmentDetails?.company)
        );

      // The weekly off, holidays, planned days off and approved leave are filled
      // in; HR still checks and submits. A planned duty wins over the weekly off.
      setHoliday(holidays.map(({ name }) => name).join(", "));
      setOnLeave(new Map(leaves.map((leave) => [String(leave.employee), leave.halfDay ? "half-day leave" : "approved leave"])));
      setDrafts({
        ...(isWeeklyOff &&
          Object.fromEntries(
            roster.filter(({ _id }) => !planned[String(_id)]).map(({ _id }) => [String(_id), { status: "WEEKLY_OFF" }])
          )),
        ...Object.fromEntries(
          roster
            .filter(holidayOf)
            .map((employee) => [
              String(employee._id),
              { status: "WEEKLY_OFF", remarks: `Holiday: ${holidayOf(employee).name}` },
            ])
        ),
        ...Object.fromEntries(
          Object.entries(planned)
            .filter(([, duty]) => duty.off)
            .map(([id]) => [id, { status: "WEEKLY_OFF" }])
        ),
        ...Object.fromEntries(
          leaves.map((leave) => [String(leave.employee), { status: leave.halfDay ? "HALF_DAY" : "LEAVE" }])
        ),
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

  const statusOf = (id) => markedEmployees.get(id)?.status || drafts[id]?.status || "";

  // The people of the company chosen at the top
  const team = employees.filter(
    (employee) => !company || employee.employmentDetails?.company === company
  );
  const term = search.trim().toLowerCase();
  const visibleEmployees = team.filter((employee) => {
    const status = statusOf(String(employee._id));
    if (statusFilter === "PENDING" ? status : statusFilter !== "ALL" && status !== statusFilter) return false;
    return [employee.personalDetails?.name, employee.employeeId, employee.employmentDetails?.clientSite].some(
      (text) => String(text || "").toLowerCase().includes(term)
    );
  });

  const counts = {};
  team.forEach(({ _id }) => {
    const status = markedEmployees.get(String(_id))?.status;
    if (status) counts[status] = (counts[status] || 0) + 1;
  });
  const saved = Object.values(counts).reduce((sum, count) => sum + count, 0);

  const unmarked = team.filter(({ _id }) => !markedEmployees.has(String(_id)));
  const ready = unmarked.filter(({ _id }) => drafts[String(_id)]?.status);
  const withoutStatus = unmarked.length - ready.length;
  const rest = visibleEmployees.filter(({ _id }) => !statusOf(String(_id)));

  const updateDraft = (employeeId, field, value) => {
    setTouched(true);
    setDrafts((previous) => ({
      ...previous,
      [employeeId]: { ...previous[employeeId], [field]: value },
    }));
  };

  const markRest = (status) => {
    setTouched(true);
    setDrafts((previous) => ({
      ...previous,
      ...Object.fromEntries(
        rest.map(({ _id }) => [String(_id), { ...previous[String(_id)], status }])
      ),
    }));
  };

  const changeDate = (date) => {
    if (!date || date > todayStr()) return;
    if (touched && !window.confirm("The statuses you chose are not submitted yet. Leave this day without saving them?")) return;
    setSelectedDate(date);
  };

  const handleSubmit = async () => {
    const records = ready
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

    try {
      setSubmitting(true);
      setError("");
      setResult(null);

      const response = await api.post("/attendance/bulk", {
        attendanceDate: selectedDate,
        records,
      });

      await Promise.all([loadData(), week.reload()]);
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
      await Promise.all([loadData(), week.reload()]);
      setCorrected(`Attendance of ${editing.employeeName} corrected.`);
    } catch (err) {
      setEditError(errorMessage(err, "Could not save the correction. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const isToday = selectedDate === todayStr();
  const days = (week.data?.days || []).map((day) => ({
    ...day,
    label: `${weekday(day.date)}${day.rate === null && day.WEEKLY_OFF ? " off" : ""}`,
  }));

  return (
    <div className="space-y-5">
      <PageHeader title="Attendance" subtitle={isHQ ? "Mark, check and correct one day at a time." : `${user.assignedSite}. Tap a letter for each person, then submit.`}>
        {isHQ && <CompanySelect value={company} onChange={setCompany} />}
        <div className="flex items-end gap-1.5">
          <button type="button" className="btn-outline !px-2.5" aria-label="Previous day" onClick={() => changeDate(addDays(selectedDate, -1))}>
            <Icon name="left" size={16} />
          </button>
          <FormField label="Date" type="date" max={todayStr()} value={selectedDate} onChange={(event) => changeDate(event.target.value)} />
          <button type="button" className="btn-outline !px-2.5" aria-label="Next day" disabled={isToday} onClick={() => changeDate(addDays(selectedDate, 1))}>
            <Icon name="right" size={16} />
          </button>
        </div>
      </PageHeader>

      <Notice>{error}</Notice>
      <Notice type="success">{corrected}</Notice>
      {result && (
        <Notice type={result.failedCount ? "warning" : "success"}>
          <p>
            Attendance saved for {plural(result.createdCount ?? 0, "person", "people")}.
            {result.failedCount > 0 && ` ${result.failedCount} could not be saved:`}
          </p>
          {(result.failedRecords || []).map((item, index) => (
            <p key={index} className="mt-1">
              {item.employeeName || "Employee"}: {item.message || item.reason || "Could not save"}
            </p>
          ))}
        </Notice>
      )}
      {holiday && !loading && (
        <Notice type="warning">Holiday: {holiday}. People are filled in as a paid day off. Change the ones who worked.</Notice>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title={isToday ? "Marked today" : `Marked on ${formatDay(selectedDate)}`} subtitle={`${saved} of ${plural(team.length, "person", "people")} saved`}>
          <StatusStrip counts={counts} unmarked={unmarked.length} />
        </Panel>
        <ChartCard
          title="Last 7 days"
          subtitle="Share of working days attended"
          columns={["Day", "Attendance"]}
          rows={days.some((day) => day.rate !== null) ? days.map((day) => [formatDay(day.date), percent(day.rate)]) : []}
          empty={week.loading ? "Loading..." : "Attendance appears here once it is marked."}
        >
          <ColumnChart
            data={days}
            xKey="date"
            series={[["rate", "Attendance"]]}
            labels
            height={150}
            domain={[0, 100]}
            ticks={[0, 50, 100]}
            formatX={(date) => days.find((day) => day.date === date)?.label || ""}
            formatTip={formatDay}
            formatY={(value) => `${value}%`}
          />
        </ChartCard>
      </div>

      <section className="card">
        <div className="flex flex-wrap items-end justify-between gap-3 p-5">
          <div>
            <h2 className="card-title">Mark attendance</h2>
            <ul className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-ink-600 dark:text-ink-300">
              {STATUSES.map((status) => (
                <li key={status.value}><strong>{status.letter}</strong> {status.label}</li>
              ))}
            </ul>
          </div>
          <div className="flex w-full flex-wrap items-end gap-2.5 sm:w-auto">
            <input type="search" aria-label="Search employees" className="input min-w-0 flex-1 sm:!w-52 sm:flex-none" placeholder="Name, ID or site" value={search} onChange={(event) => setSearch(event.target.value)} />
            <select aria-label="Show" className="input !w-auto" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="ALL">Everyone</option>
              <option value="PENDING">No status yet</option>
              {STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
            </select>
            <span className="flex w-full gap-1 sm:w-auto">
              <button type="button" className="btn-soft flex-1" disabled={!rest.length} onClick={() => markRest("PRESENT")}>
                Mark the rest Present
              </button>
              <ActionMenu
                label="Mark the rest as something else"
                items={STATUSES.slice(1).map((status) => ({
                  label: `Mark the rest ${status.label}`,
                  disabled: !rest.length,
                  onClick: () => markRest(status.value),
                }))}
              />
            </span>
          </div>
        </div>

        <div className={`hidden border-t px-5 py-3 table-head ${COLUMNS}`}>
          <span>Employee</span><span>Status</span><span>In</span><span>Out</span><span>Note</span><span />
        </div>
        <ul className="space-y-3 border-ink-100 px-4 pb-4 dark:border-ink-800 xl:space-y-0 xl:divide-y xl:divide-ink-100 xl:px-0 xl:pb-0 dark:xl:divide-ink-800">
          {visibleEmployees.map((employee) => {
            const id = String(employee._id);
            const existing = markedEmployees.get(id);
            const draft = existing || drafts[id] || {};
            const name = employee.personalDetails?.name || "Employee";
            const job = employee.employmentDetails || {};
            const field = (key, props) => (
              <input
                {...props}
                aria-label={`${props.label} of ${name}`}
                className="input"
                value={draft[key] || ""}
                onChange={(event) => updateDraft(id, key, event.target.value)}
              />
            );

            return (
              <li key={id} className={`rounded-xl border border-ink-100 p-3.5 dark:border-ink-800 xl:rounded-none xl:border-0 xl:px-5 xl:py-2.5 ${COLUMNS}`}>
                <div className="mb-3 flex items-center justify-between gap-3 xl:mb-0">
                  <Person
                    name={name}
                    detail={[employee.employeeId, isHQ && job.clientSite, onLeave.get(id)].filter(Boolean).join(" · ")}
                    more={duties[id] && (duties[id].off ? "Day off planned" : `${duties[id].shiftName} ${duties[id].startTime}–${duties[id].endTime}`)}
                  />
                  {!existing && (
                    <button type="button" className="btn-ghost btn-small shrink-0 xl:hidden" aria-expanded={openId === id} onClick={() => setOpenId(openId === id ? "" : id)}>
                      Time, note
                    </button>
                  )}
                </div>
                <StatusButtons name={name} value={draft.status || ""} disabled={Boolean(existing)} onChange={(status) => updateDraft(id, "status", status)} />

                {existing ? (
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-600 dark:text-ink-300 xl:contents">
                    <span className={existing.checkIn ? "" : "hidden xl:inline"}><span className="xl:hidden">In </span>{existing.checkIn || "—"}</span>
                    <span className={existing.checkOut ? "" : "hidden xl:inline"}>
                      <span className="xl:hidden">Out </span>{existing.checkOut || "—"}
                      <NextDay show={isNextDay(existing.checkIn, existing.checkOut)} />
                    </span>
                    <span className={`min-w-0 break-words ${existing.remarks || existing.source === "MACHINE" ? "" : "hidden xl:inline"}`}>{existing.source === "MACHINE" ? `From the machine${existing.remarks ? `. ${existing.remarks}` : ""}` : existing.remarks || "—"}</span>
                    <button
                      type="button"
                      className="btn-soft btn-small ml-auto"
                      aria-label={`Correct attendance of ${existing.employeeName}`}
                      onClick={() => {
                        setEditError("");
                        setEditing({ ...existing, reason: "" });
                      }}
                    >
                      Correct
                    </button>
                  </div>
                ) : (
                  <div className={`${openId === id ? "mt-3 grid grid-cols-2 gap-2.5" : "hidden"} xl:contents`}>
                    <div>{field("checkIn", { type: "time", label: "Time in" })}</div>
                    <div>
                      {field("checkOut", { type: "time", label: "Time out" })}
                      <NextDay show={isNextDay(draft.checkIn, draft.checkOut)} />
                    </div>
                    <div className="col-span-2 xl:col-span-1">{field("remarks", { type: "text", label: "Note", placeholder: "Note" })}</div>
                    <span className="hidden xl:block" />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {!visibleEmployees.length && (
          <p className="px-5 pb-10 pt-4 text-center text-sm text-ink-500 dark:text-ink-300">
            {loading ? "Loading attendance..." : employees.length ? "Nobody matches." : "No approved active employees found."}
          </p>
        )}

        <div className="sticky bottom-14 z-20 flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t border-ink-100 bg-white/95 px-5 py-3.5 backdrop-blur dark:border-ink-800 dark:bg-ink-900/95 lg:bottom-0">
          <p className="text-sm text-ink-600 dark:text-ink-300" role="status">
            {loading
              ? "Loading..."
              : !unmarked.length
                ? "Everyone is marked for this day."
                : withoutStatus
                  ? `${withoutStatus} ${withoutStatus === 1 ? "person still needs" : "people still need"} a status`
                  : `${ready.length} ready to submit`}
          </p>
          <button type="button" className="btn-primary w-full sm:w-auto" onClick={handleSubmit} disabled={submitting || loading || !ready.length}>
            {submitting ? "Submitting..." : `Submit attendance${ready.length ? ` (${ready.length})` : ""}`}
          </button>
        </div>
      </section>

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
                {STATUSES.map((status) => (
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
