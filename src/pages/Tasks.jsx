import { useState } from "react";
import PageHeader from "../components/ui/PageHeader";
import api from "../api/axios";
import useApi from "../hooks/useApi";
import Badge from "../components/ui/Badge";
import EmployeeSelect from "../components/ui/EmployeeSelect";
import Modal from "../components/ui/Modal";
import Notice from "../components/ui/Notice";
import { errorMessage, formatDay, titleCase, todayStr } from "../utils/format";

const STATUSES = ["TO_DO", "IN_PROGRESS", "DONE"];
const PRIORITIES = ["LOW", "MEDIUM", "HIGH"];

const emptyForm = () => ({
  title: "",
  description: "",
  employee: "",
  priority: "MEDIUM",
  dueDate: todayStr(),
});

export default function Tasks() {
  const [status, setStatus] = useState("");
  const { data, error, loading, reload } = useApi(`/tasks${status ? `?status=${status}` : ""}`);
  const tasks = data?.tasks || [];

  const [form, setForm] = useState(null); // has _id when editing
  const [deleting, setDeleting] = useState(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");

  const save = async (request, done = () => {}) => {
    try {
      setSaving(true);
      setActionError("");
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
    const { _id, ...body } = form;
    save(
      () => (_id ? api.patch(`/tasks/${_id}`, body) : api.post("/tasks", body)),
      () => setForm(null)
    );
  };

  const openForm = (task) => {
    setActionError("");
    setForm(
      task
        ? {
            _id: task._id,
            title: task.title,
            description: task.description,
            employee: task.employee,
            priority: task.priority,
            dueDate: task.dueDate,
          }
        : emptyForm()
    );
  };

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <div className="space-y-6">
      <PageHeader title="Tasks" subtitle="Assign work to employees and follow it through.">
        <select className="input max-w-[180px]" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
        </select>
        <button className="btn-primary" onClick={() => openForm()}>+ Assign task</button>
      </PageHeader>

      <Notice>{error || (!form && !deleting && actionError)}</Notice>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="table-head">
              <th className="p-4 font-medium">Task</th>
              <th className="p-4 font-medium">Assigned to</th>
              <th className="p-4 font-medium">Priority</th>
              <th className="p-4 font-medium">Due date</th>
              <th className="p-4 font-medium">Status</th>
              <th className="p-4 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => {
              const overdue = task.status !== "DONE" && task.dueDate < todayStr();
              return (
                <tr key={task._id} className="table-row">
                  <td className="p-4">
                    <p className="font-medium text-ink-800 dark:text-ink-100">{task.title}</p>
                    {task.description && (
                      <p className="mt-0.5 max-w-[280px] truncate text-xs text-ink-400" title={task.description}>
                        {task.description}
                      </p>
                    )}
                  </td>
                  <td className="p-4">
                    {task.employeeName}
                    <p className="text-xs text-ink-400">{task.employeeId} · {task.clientSite}</p>
                  </td>
                  <td className="p-4"><Badge status={titleCase(task.priority)} /></td>
                  <td className={`p-4 ${overdue ? "font-medium text-red-600 dark:text-red-400" : ""}`}>
                    {formatDay(task.dueDate)}{overdue ? " (overdue)" : ""}
                  </td>
                  <td className="p-4">
                    <select
                      className="input max-w-[130px] !px-2 !py-1 text-xs"
                      aria-label={`Status of ${task.title}`}
                      value={task.status}
                      disabled={saving}
                      onChange={(e) => {
                        const next = e.target.value;
                        save(() => api.patch(`/tasks/${task._id}`, { status: next }));
                      }}
                    >
                      {STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
                    </select>
                  </td>
                  <td className="p-4">
                    <div className="flex justify-end gap-2">
                      <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => openForm(task)}>Edit</button>
                      <button
                        className="btn-ghost !px-2 !py-1 text-xs !text-red-600 dark:!text-red-400"
                        onClick={() => {
                          setActionError("");
                          setDeleting(task);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {tasks.length === 0 && !error && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-ink-400">
                  {loading ? "Loading..." : "No tasks found."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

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
                <label className="label" htmlFor="task-priority">Priority</label>
                <select id="task-priority" className="input" value={form.priority} onChange={set("priority")}>
                  {PRIORITIES.map((p) => <option key={p} value={p}>{titleCase(p)}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="task-due">Due date</label>
                <input id="task-due" type="date" className="input" required value={form.dueDate} onChange={set("dueDate")} />
              </div>
            </div>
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
