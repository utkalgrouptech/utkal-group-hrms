import { useState } from "react";
import api from "../../api/axios";
import useApi from "../../hooks/useApi";
import { errorMessage, formatDay, todayStr } from "../../utils/format";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Notice from "../ui/Notice";
import { personLabel, teamBelow } from "./hierarchy";

// Hands a task to someone else. The person's own team comes first in the list.
export default function DelegateTask({ task, isHQ, onClose, onDone }) {
  const { data, error: loadError } = useApi("/team");
  const today = todayStr();
  const late = task.dueDate < today;
  const [form, setForm] = useState({ employee: "", dueDate: late ? today : task.dueDate, note: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const people = (data?.people || []).filter((person) => person._id !== task.employee);
  const team = teamBelow(data?.people || [], task.employee);
  const others = people.filter((person) => !team.includes(person));
  const options = (list) => list.map((person) => <option key={person._id} value={person._id}>{personLabel(person, isHQ)}</option>);

  const submit = async (event) => {
    event.preventDefault();
    try {
      setSaving(true);
      setError("");
      const response = await api.post(`/tasks/${task._id}/delegate`, form);
      await onDone(response.data.message);
    } catch (err) {
      setError(errorMessage(err, "Could not hand over the task. Please try again."));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Delegate task"
      subtitle={task.title}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button type="submit" form="delegate-form" className="btn-primary" disabled={saving}>{saving ? "Saving..." : "Delegate"}</button>
        </>
      }
    >
      <form id="delegate-form" onSubmit={submit} className="space-y-4">
        <p className="text-sm text-ink-600 dark:text-ink-300">Now with {task.employeeName}, to finish by {formatDay(task.dueDate)}.</p>
        <FormField label="Hand over to" required value={form.employee} onChange={set("employee")} hint={data && !team.length ? `${task.employeeName} has no team yet. Set it under Tasks > Team.` : ""}>
          <option value="">{data ? "Select employee" : "Loading employees..."}</option>
          {team.length > 0 && <optgroup label={`Team of ${task.employeeName}`}>{options(team)}</optgroup>}
          {team.length > 0 ? <optgroup label="Other people">{options(others)}</optgroup> : options(others)}
        </FormField>
        <FormField
          label="To finish by"
          type="date"
          required
          min={task.startDate > today ? task.startDate : today}
          max={late ? undefined : task.dueDate}
          hint={late ? "The task is late, so it needs a new end date." : "Not later than the end date of the task"}
          value={form.dueDate}
          onChange={set("dueDate")}
        />
        <FormField label="Note (optional)" rows={2} maxLength={500} value={form.note} onChange={set("note")} />
        <Notice>{loadError || error}</Notice>
      </form>
    </Modal>
  );
}
