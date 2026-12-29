import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api/axios";
import DelegateTask from "../components/tasks/DelegateTask";
import TaskDetails from "../components/tasks/TaskDetails";
import Team from "../components/tasks/Team";
import { AddAttachment, attachmentBody, doneDay, DuePill, KINDS, PRIORITY_TONES, taskDates } from "../components/tasks/taskParts";
import ChartCard from "../components/charts/ChartCard";
import ColumnChart from "../components/charts/ColumnChart";
import RankedBars from "../components/charts/RankedBars";
import ActionMenu from "../components/ui/ActionMenu";
import EmployeeSelect from "../components/ui/EmployeeSelect";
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
import { addDays, daysBetween, errorMessage, percent, plural, shortDay, titleCase, todayStr, topRows } from "../utils/format";

const STATUSES = [["TO_DO", "To do"], ["IN_PROGRESS", "In progress"], ["DONE", "Done"]];
const PAGE_SIZE = 20;
const COLUMN_SIZE = 8; // cards shown in a column before "Show more"

const isLate = (task) => task.status !== "DONE" && task.dueDate < todayStr();
const mondayOf = (date) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

const PRIORITIES = ["LOW", "MEDIUM", "HIGH"];

// The dates, how many attachments a task has, and who had it before
function Extras({ task, dates = true, className = "" }) {
  const from = task.delegations?.at(-1)?.fromName;
  const files = task.attachments.length;
  if (!dates && !files && !from) return null;
  return (
    <p className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-500 dark:text-ink-300 ${className}`}>
      {dates && <span>{taskDates(task)}</span>}
      {files > 0 && <span className="inline-flex items-center gap-1"><Icon name="file" size={14} /> {plural(files, "attachment")}</span>}
      {from && <span>Delegated by {from}</span>}
    </p>
  );
}

const emptyForm = () => ({
  title: "",
  description: "",
  employee: "",
  priority: "MEDIUM",
  startDate: todayStr(),
  dueDate: todayStr(),
  attachments: [], // sent after the task is saved
});

export default function Tasks() {
  const { user } = useAuth();
  const isHQ = user.role !== ROLES.HR;
  const [params] = useSearchParams();
  const [view, setView] = useState("board");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState([]); // columns that show every card
  const { data, error, loading, reload } = useApi("/tasks");
  const tasks = data?.tasks || [];

  // "Assign a task" on the dashboard opens the form straight away
  const [form, setForm] = useState(() => (params.has("new") ? emptyForm() : null)); // has _id when editing
  const [deleting, setDeleting] = useState(null);
  const [viewingId, setViewingId] = useState("");
  const [delegating, setDelegating] = useState(null);
  const [message, setMessage] = useState("");
  const viewing = tasks.find((task) => task._id === viewingId);
  const [saving, setSaving] = useState(false);
  const draft = useRef(false); // an attachment is typed but not added
  const [actionError, setActionError] = useState("");

  const save = async (request, done = () => {}) => {
    try {
      setSaving(true);
      setActionError("");
      setMessage("");
      await request();
      done();
      await reload();
    } catch (err) {
      setActionError(errorMessage(err, "Could not save. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    const { _id, attachments, oldDates, ...body } = form;
    if (body.startDate && body.dueDate < body.startDate) return setActionError("The end date cannot be before the start date.");
    if (draft.current) return setActionError("Press Add to keep the attachment, or Cancel to leave it out.");
    if (_id) return save(() => api.patch(`/tasks/${_id}`, body), () => setForm(null));

    const missing = [];
    return save(
      async () => {
        const { data: reply } = await api.post("/tasks", body);
        // One after the other, so they keep their order
        for (const item of attachments) {
          await api.post(`/tasks/${reply.task._id}/attachments`, attachmentBody(item)).catch((err) => {
            missing.push(`${item.file?.name || KINDS[item.kind][0]}: ${errorMessage(err, "could not be saved")}`);
          });
        }
      },
      () => {
        setForm(null);
        if (missing.length) setActionError(`The task is saved, but not every attachment. Open the task and add again: ${missing.join("; ")}`);
      }
    );
  };

  const openForm = (task, employee = "") => {
    setActionError("");
    setMessage("");
    setForm(
      task
        ? {
            _id: task._id,
            title: task.title,
            description: task.description,
            employee: task.employee,
            priority: task.priority,
            startDate: task.startDate || "",
            dueDate: task.dueDate,
            oldDates: !task.startDate, // made before start dates existed
          }
        : { ...emptyForm(), employee }
    );
  };

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  // The end date follows the start date until it is later
  const setStart = ({ target: { value } }) =>
    setForm({ ...form, startDate: value, dueDate: form.dueDate < value ? value : form.dueDate });
  const openDelegate = (task) => {
    setMessage("");
    setViewingId("");
    setDelegating(task);
  };

  const today = todayStr();
  const open = tasks.filter((task) => task.status !== "DONE");
  const late = open.filter(isLate);
  const oldest = late.reduce((most, task) => Math.max(most, daysBetween(task.dueDate, today)), 0);
  const thisWeek = open.filter((task) => task.dueDate >= today && task.dueDate <= addDays(mondayOf(today), 6));
  const dueToday = thisWeek.filter((task) => task.dueDate === today).length;
  const finished = tasks.filter((task) => task.status === "DONE");
  const recent = finished.filter((task) => doneDay(task) >= addDays(today, -29));
  const onTime = recent.length
    ? Math.round((recent.filter((task) => doneDay(task) <= task.dueDate).length / recent.length) * 100)
    : null;

  const weeks = Array.from({ length: 6 }, (_, index) => {
    const week = addDays(mondayOf(today), (index - 5) * 7);
    return { week, done: finished.filter((task) => mondayOf(doneDay(task)) === week).length };
  });

  const people = {};
  open.forEach((task) => {
    const person = (people[task.employee] ||= { key: task.employee, name: task.employeeName, value: 0, late: 0 });
    person.value += 1;
    if (isLate(task)) person.late += 1;
  });
  const openByPerson = topRows(
    Object.values(people)
      .sort((a, b) => b.value - a.value || b.late - a.late || a.name.localeCompare(b.name))
      .map((person) => ({
        ...person,
        alert: person.late > 0,
        text: person.late ? `${person.value}, ${person.late === person.value ? "" : `${person.late} `}late` : String(person.value),
      })),
    7,
    "more people"
  );

  const term = search.trim().toLowerCase();
  const matching = tasks.filter((task) =>
    [task.title, task.employeeName, task.employeeId, task.clientSite].some((text) => String(text || "").toLowerCase().includes(term))
  );
  const listed = matching.filter((task) => !status || task.status === status);

  const move = (task, next) => save(() => api.patch(`/tasks/${task._id}`, { status: next }));
  const menu = (task) => (
    <ActionMenu
      label={`More for ${task.title}`}
      items={[
        ...STATUSES.filter(([key]) => key !== task.status).map(([key, label]) => ({
          label: key === "DONE" ? "Mark done" : `Move to ${label}`,
          icon: key === "DONE" ? "tick" : "right",
          disabled: saving,
          onClick: () => move(task, key),
        })),
        { label: "Open", icon: "eye", onClick: () => setViewingId(task._id) },
        task.status !== "DONE" && { label: "Delegate", icon: "swap", onClick: () => openDelegate(task) },
        { label: "Edit", icon: "edit", onClick: () => openForm(task) },
        {
          label: "Delete",
          icon: "trash",
          danger: true,
          onClick: () => {
            setActionError("");
            setDeleting(task);
          },
        },
      ]}
    />
  );

  return (
    <div className="space-y-5">
      <PageHeader title="Tasks" subtitle="Give work to people and follow it through.">
        <Tabs value={view} onChange={setView} tabs={[["board", "Board"], ["list", "List"], ["team", "Team"]]} />
        <button type="button" className="btn-primary" onClick={() => openForm()}>
          <Icon name="plus" size={16} /> Assign task
        </button>
      </PageHeader>

      <Notice>{error || (!form && !deleting && actionError)}</Notice>
      <Notice type="success">{message}</Notice>

      {view === "team" && (
        <Team
          isHQ={isHQ}
          openTasks={Object.fromEntries(Object.values(people).map((person) => [person.key, person.value]))}
          onAssign={(person) => openForm(null, person._id)}
        />
      )}

      {view !== "team" && <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Overdue" value={data && late.length} note={data && (late.length ? `Oldest is ${plural(oldest, "day")} late` : "Nothing is late")} tone={late.length ? "bad" : "good"} icon="alert" />
        <StatCard label="Ending this week" value={data && thisWeek.length} note={data && (dueToday ? `${dueToday} ${dueToday === 1 ? "ends" : "end"} today` : "None ends today")} tone={dueToday ? "warn" : undefined} icon="calendar" />
        <StatCard label="Done on time" value={data && percent(onTime)} note={recent.length || !data ? "Last 30 days" : "Nothing finished in 30 days"} tone={onTime === null ? undefined : onTime >= 75 ? "good" : "warn"} icon="check" />
      </div>

      <div className="flex flex-wrap gap-2.5">
        <input
          type="search"
          aria-label="Search tasks"
          className="input !w-72 max-w-full"
          placeholder={isHQ ? "Task, person or site" : "Task or person"}
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(1); }}
        />
        {view === "list" && (
          <select aria-label="Status" className="input !w-auto" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            {STATUSES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        )}
      </div>

      {view === "board" ? (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
          {STATUSES.map(([key, label]) => {
            const cards = matching.filter((task) => task.status === key);
            // The latest finished work first; open work by due date
            if (key === "DONE") cards.sort((a, b) => doneDay(b).localeCompare(doneDay(a)));
            const shown = opened.includes(key) ? cards : cards.slice(0, COLUMN_SIZE);
            return (
              <section key={key} aria-label={label} className="rounded-xl bg-[#E9ECF8] p-3.5 dark:bg-ink-900/60">
                <div className="mb-3 flex items-center justify-between px-1">
                  <h2 className="card-title">{label}</h2>
                  <Pill tone="blue">{cards.length}</Pill>
                </div>
                <ul className="space-y-3">
                  {shown.map((task) => (
                    <li key={task._id} className="card p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="min-w-0 break-words font-semibold text-ink-900 dark:text-white">
                          <button type="button" className="text-left hover:underline" onClick={() => setViewingId(task._id)}>{task.title}</button>
                        </h3>
                        <div className="-my-1.5 -mr-2 flex shrink-0 items-center">
                          <Pill tone={PRIORITY_TONES[task.priority]}>{titleCase(task.priority)}</Pill>
                          {menu(task)}
                        </div>
                      </div>
                      {task.description && (
                        <p className="mt-1 line-clamp-2 text-[13px] text-ink-600 dark:text-ink-300" title={task.description}>{task.description}</p>
                      )}
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-[13px] text-ink-600 dark:text-ink-300" title={task.clientSite}>
                          {task.employeeName}{isHQ && `, ${task.clientSite}`}
                        </span>
                        <DuePill task={task} />
                      </div>
                      <Extras task={task} className="mt-1.5" />
                    </li>
                  ))}
                </ul>
                {!cards.length && (
                  <p className="px-1 py-6 text-center text-sm text-ink-500 dark:text-ink-300">{loading ? "Loading..." : "Nothing here"}</p>
                )}
                {shown.length < cards.length && (
                  <button type="button" className="btn-ghost mt-2 w-full" onClick={() => setOpened([...opened, key])}>
                    Show {cards.length - shown.length} more
                  </button>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <Panel flush title="All tasks" subtitle={plural(listed.length, "task")}>
          <div className="relative overflow-x-auto">
            <table className="table-cards w-full min-w-[820px] text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-3">Task</th>
                  <th className="px-3 py-3">Person</th>
                  <th className="px-3 py-3">Priority</th>
                  <th className="px-3 py-3">Dates</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {listed.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((task) => (
                  <tr key={task._id} className="table-row">
                    <td className="max-w-[320px] px-5 py-2.5">
                      <button type="button" className="text-left font-medium text-ink-900 hover:underline dark:text-white" onClick={() => setViewingId(task._id)}>{task.title}</button>
                      {task.description && <p className="truncate text-xs text-ink-500 dark:text-ink-300" title={task.description}>{task.description}</p>}
                      <Extras task={task} dates={false} />
                    </td>
                    <td className="px-3 py-2.5"><Person name={task.employeeName} detail={isHQ ? task.clientSite : task.employeeId} /></td>
                    <td className="px-3 py-2.5"><Pill tone={PRIORITY_TONES[task.priority]}>{titleCase(task.priority)}</Pill></td>
                    <td className="px-3 py-2.5">
                      <p className="mb-1 whitespace-nowrap text-[13px]">{taskDates(task)}</p>
                      <DuePill task={task} />
                    </td>
                    <td className="px-3 py-2.5">
                      <select className="input !w-auto" aria-label={`Status of ${task.title}`} value={task.status} disabled={saving} onChange={(event) => move(task, event.target.value)}>
                        {STATUSES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                      </select>
                    </td>
                    <td className="px-5 py-2.5 text-right">{menu(task)}</td>
                  </tr>
                ))}
                {!listed.length && !error && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-ink-500 dark:text-ink-300">{loading ? "Loading..." : "No tasks found."}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pager page={page} limit={PAGE_SIZE} total={listed.length} onChange={setPage} />
        </Panel>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Finished each week"
          subtitle="Tasks done, by the Monday of the week"
          columns={["Week from", "Done"]}
          rows={finished.length ? weeks.map((row) => [shortDay(row.week), row.done]) : []}
          empty={loading ? "Loading..." : "Finished tasks appear here."}
        >
          <ColumnChart data={weeks} xKey="week" series={[["done", "Done"]]} labels formatX={shortDay} formatTip={(week) => `Week from ${shortDay(week)}`} />
        </ChartCard>
        <ChartCard
          title="Open work by person"
          subtitle="Tasks not finished. Orange has late work."
          columns={["Person", "Open"]}
          rows={openByPerson.map((row) => [row.name, row.text ?? row.value])}
          empty={loading ? "Loading..." : "No open tasks."}
        >
          <RankedBars rows={openByPerson} />
        </ChartCard>
      </div>
      </>}

      {viewing && (
        <TaskDetails
          task={viewing}
          onChanged={reload}
          onEdit={() => { setViewingId(""); openForm(viewing); }}
          onDelegate={() => openDelegate(viewing)}
          onClose={() => setViewingId("")}
        />
      )}
      {delegating && (
        <DelegateTask
          task={delegating}
          isHQ={isHQ}
          onClose={() => setDelegating(null)}
          onDone={async (text) => {
            setDelegating(null);
            setMessage(text);
            await reload();
          }}
        />
      )}

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?._id ? "Edit task" : "Assign task"}
        footer={
          <>
            <button className="btn-outline" onClick={() => setForm(null)}>Cancel</button>
            <button className="btn-primary" type="submit" form="task-form" disabled={saving}>
              {form?._id ? "Save changes" : "Assign task"}
            </button>
          </>
        }
      >
        {form && (
          <form id="task-form" onSubmit={submit} className="space-y-4">
            <div>
              <label className="label" htmlFor="task-title">Title</label>
              <input id="task-title" className="input" required maxLength={150} value={form.title} onChange={set("title")} />
            </div>
            <div>
              <label className="label" htmlFor="task-description">Description</label>
              <textarea id="task-description" className="input" rows={3} maxLength={2000} value={form.description} onChange={set("description")} placeholder="What needs to get done?" />
            </div>
            <div>
              <label className="label" htmlFor="task-employee">Assign to</label>
              <EmployeeSelect id="task-employee" value={form.employee} onChange={(employee) => setForm({ ...form, employee })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="task-start">Start date</label>
                <input id="task-start" type="date" className="input" required={!form.oldDates} value={form.startDate} onChange={setStart} />
              </div>
              <div>
                <label className="label" htmlFor="task-due">End date</label>
                <input id="task-due" type="date" className="input" required min={form._id || form.startDate > today ? form.startDate : today} value={form.dueDate} onChange={set("dueDate")} />
              </div>
              <div className="col-span-2">
                <label className="label" htmlFor="task-priority">Priority</label>
                <select id="task-priority" className="input" value={form.priority} onChange={set("priority")}>
                  {PRIORITIES.map((p) => <option key={p} value={p}>{titleCase(p)}</option>)}
                </select>
              </div>
            </div>
            {form.attachments ? (
              <div>
                <p className="label">Attachments (optional)</p>
                {form.attachments.length > 0 && (
                  <ul className="mb-2.5 space-y-1.5">
                    {form.attachments.map((item, index) => (
                      <li key={index} className="flex items-center justify-between gap-2 rounded-lg border border-ink-100 py-1 pl-3 pr-1 text-sm dark:border-ink-800">
                        <span className="min-w-0 truncate text-ink-700 dark:text-ink-200"><strong>{KINDS[item.kind][0]}</strong> {item.file?.name || item.text}</span>
                        <button type="button" className="btn-ghost shrink-0 !px-2" aria-label={`Remove ${item.file?.name || KINDS[item.kind][0]}`} onClick={() => setForm({ ...form, attachments: form.attachments.filter((other) => other !== item) })}>
                          <Icon name="close" size={16} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {form.attachments.length < 10 && <AddAttachment draft={draft} onAdd={(item) => setForm({ ...form, attachments: [...form.attachments, item] })} />}
              </div>
            ) : (
              <p className="text-xs text-ink-500 dark:text-ink-300">Open the task to add or remove attachments.</p>
            )}
            <Notice>{actionError}</Notice>
          </form>
        )}
      </Modal>

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete this task?"
        footer={
          <>
            <button className="btn-outline" onClick={() => setDeleting(null)}>Cancel</button>
            <button
              className="btn-danger"
              disabled={saving}
              onClick={() => save(() => api.delete(`/tasks/${deleting._id}`), () => setDeleting(null))}
            >
              Delete
            </button>
          </>
        }
      >
        <p className="mb-3 text-sm text-ink-600 dark:text-ink-300">
          “{deleting?.title}” will be removed. This can't be undone.
        </p>
        <Notice>{actionError}</Notice>
      </Modal>
    </div>
  );
}
