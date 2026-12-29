import { useEffect, useState } from "react";
import FormField from "../ui/FormField";
import Icon from "../ui/Icon";
import Pill from "../ui/Pill";
import { daysBetween, plural, shortDay, todayStr } from "../../utils/format";

export const PRIORITY_TONES = { LOW: "gray", MEDIUM: "blue", HIGH: "red" };

// The day in India. Old finished tasks have no completedAt, only the last change.
export const doneDay = (task) =>
  new Date(task.completedAt || task.updatedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

// "5 Jan to 10 Jan". Tasks from before start dates existed show only the end.
export const taskDates = (task) =>
  task.startDate && task.startDate !== task.dueDate
    ? `${shortDay(task.startDate)} to ${shortDay(task.dueDate)}`
    : shortDay(task.dueDate);

export function DuePill({ task }) {
  if (task.status === "DONE") return <Pill tone="green">Done {shortDay(doneDay(task))}</Pill>;
  const left = daysBetween(todayStr(), task.dueDate);
  if (left < 0) return <Pill tone="red">{plural(-left, "day")} late</Pill>;
  return <Pill tone={left ? "gray" : "orange"}>{left ? `Ends ${shortDay(task.dueDate)}` : "Ends today"}</Pill>;
}

export const KINDS = {
  KPI: ["KPI", "Target", "Such as: 95% attendance this month"],
  NOTE: ["Note", "Note", ""],
  IMAGE: ["Image", "About the picture (optional)", ""],
  FLOW_CHART: ["Flow chart", "About the flow chart (optional)", ""],
  OTHER: ["Other file", "About the file (optional)", ""],
};
const PICTURES = ".jpg,.jpeg,.png";
const FILES = `${PICTURES},.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt`;
const MAX_SIZE = 5 * 1024 * 1024;

export const attachmentBody = ({ kind, text, file }) => {
  const body = new FormData();
  body.append("kind", kind);
  body.append("text", text);
  if (file) body.append("file", file);
  return body;
};

// Asks for one KPI, note, picture, flow chart or other file. It is not a form,
// because it also stands inside the form of a new task.
// `draft` is a ref that tells whether something is typed or chosen, not added yet
export function AddAttachment({ busy, draft, onAdd }) {
  const [item, setItem] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!draft) return undefined;
    draft.current = Boolean(item?.file || item?.text.trim());
    return () => { draft.current = false; };
  }, [draft, item]);

  const start = () => {
    setError("");
    setItem({ kind: "KPI", text: "", file: null });
  };

  if (!item) {
    return (
      <button type="button" className="btn-soft btn-small" disabled={busy} onClick={start}>
        <Icon name="plus" size={16} /> Add KPI, note, image or flow chart
      </button>
    );
  }

  const [, label, placeholder] = KINDS[item.kind];
  const written = ["KPI", "NOTE"].includes(item.kind); // a text alone is enough
  const add = async () => {
    if (!item.file && !(written && item.text.trim())) {
      return setError(written ? "Please write something or choose a file." : "Please choose a file.");
    }
    if (item.file?.size > MAX_SIZE) return setError("The file is too large. The limit is 5 MB.");
    setError("");
    // Stays open when it could not be saved, so nothing has to be typed again
    if ((await onAdd({ ...item, text: item.text.trim() })) !== false) setItem(null);
  };

  return (
    <div className="space-y-3 rounded-lg bg-ink-50 p-4 dark:bg-ink-950/40">
      <FormField label="What are you adding?" value={item.kind} onChange={(event) => setItem({ ...item, kind: event.target.value, file: null })}>
        {Object.entries(KINDS).map(([key, [name]]) => <option key={key} value={key}>{name}</option>)}
      </FormField>
      <FormField label={label} rows={written ? 3 : 2} maxLength={2000} placeholder={placeholder} value={item.text} onChange={(event) => setItem({ ...item, text: event.target.value })} />
      <FormField
        key={item.kind}
        label={written ? "File (optional)" : "File"}
        type="file"
        accept={item.kind === "IMAGE" ? PICTURES : FILES}
        hint={item.kind === "IMAGE" ? "JPG or PNG, up to 5 MB" : "Picture, PDF, Word, Excel, PowerPoint, CSV or text, up to 5 MB"}
        onChange={(event) => setItem({ ...item, file: event.target.files[0] || null })}
      />
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-outline btn-small" onClick={() => setItem(null)}>Cancel</button>
        <button type="button" className="btn-primary btn-small" disabled={busy} onClick={add}>{busy ? "Adding..." : "Add"}</button>
      </div>
    </div>
  );
}
