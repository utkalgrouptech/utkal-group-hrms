import { useEffect, useState } from "react";
import api from "../../api/axios";
import { downloadFile, fetchFile } from "../../utils/download";
import { errorMessage, formatDay, plural, shortDay, titleCase } from "../../utils/format";
import Icon from "../ui/Icon";
import Modal from "../ui/Modal";
import Notice from "../ui/Notice";
import Pill from "../ui/Pill";
import { AddAttachment, attachmentBody, DuePill, KINDS, PRIORITY_TONES } from "./taskParts";

const isPicture = (item) => item.isFile && /\.(jpe?g|png)$/i.test(item.name);
const dayOf = (time) => new Date(time).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const muted = "text-[13px] text-ink-500 dark:text-ink-300";

function Picture({ path, name }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let current = "";
    let open = true;
    fetchFile(path)
      .then((file) => {
        if (!open) return;
        current = URL.createObjectURL(file);
        setUrl(current);
      })
      .catch(() => {}); // the download button says what is wrong
    return () => {
      open = false;
      if (current) URL.revokeObjectURL(current);
    };
  }, [path]);
  return url && <img src={url} alt={name} className="mt-2 max-h-72 rounded-lg border border-ink-100 dark:border-ink-800" />;
}

// Everything about one task: dates, attachments and who handed it to whom.
export default function TaskDetails({ task, onChanged, onEdit, onDelegate, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const base = `/tasks/${task._id}/attachments`;

  const run = async (request) => {
    try {
      setBusy(true);
      setError("");
      await request();
      return true;
    } catch (err) {
      setError(err.response ? errorMessage(err, "Could not save. Please try again.") : err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = (item) =>
    run(async () => {
      await api.post(base, attachmentBody(item));
      await onChanged();
    });
  const remove = (item) => {
    if (!window.confirm(`Remove this ${KINDS[item.kind][0].toLowerCase()}?`)) return;
    run(async () => {
      await api.delete(`${base}/${item._id}`);
      await onChanged();
    });
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={task.title}
      subtitle={`${task.employeeName} · ${task.employeeId} · ${task.clientSite}`}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onEdit}><Icon name="edit" size={16} /> Edit</button>
          {task.status !== "DONE" && (
            <button type="button" className="btn-primary" onClick={onDelegate}><Icon name="swap" size={16} /> Delegate</button>
          )}
        </>
      }
    >
      <div className="space-y-5 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={PRIORITY_TONES[task.priority]}>{titleCase(task.priority)} priority</Pill>
          <DuePill task={task} />
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ["Start date", task.startDate ? formatDay(task.startDate) : "Not set"],
            ["End date", formatDay(task.dueDate)],
            ["Given by", task.assignedBy?.name || "—"],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className={muted}>{label}</dt>
              <dd className="font-medium text-ink-900 dark:text-white">{value}</dd>
            </div>
          ))}
        </dl>
        {task.description && <p className="whitespace-pre-line break-words text-ink-700 dark:text-ink-200">{task.description}</p>}

        <section className="space-y-3">
          <h4 className="card-title !text-sm">Attachments</h4>
          <Notice>{error}</Notice>
          {task.attachments.length > 0 && (
            <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100 dark:divide-ink-800 dark:border-ink-800">
              {task.attachments.map((item) => (
                <li key={item._id} className="p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2">
                        <Pill tone="blue">{KINDS[item.kind][0]}</Pill>
                        {item.isFile && <span className="break-all font-medium text-ink-900 dark:text-white">{item.name}</span>}
                      </p>
                      {item.text && <p className="mt-1.5 whitespace-pre-line break-words text-ink-700 dark:text-ink-200">{item.text}</p>}
                      <p className={`mt-1 ${muted}`}>{item.addedByName}, {dayOf(item.addedAt)}</p>
                    </div>
                    <div className="flex shrink-0">
                      {item.isFile && (
                        <button type="button" className="btn-ghost !px-2" title="Download" aria-label={`Download ${item.name}`} disabled={busy} onClick={() => run(() => downloadFile(`${base}/${item._id}`, item.name))}>
                          <Icon name="download" size={18} />
                        </button>
                      )}
                      <button type="button" className="btn-ghost !px-2" title="Remove" aria-label={`Remove ${item.name || KINDS[item.kind][0]}`} disabled={busy} onClick={() => remove(item)}>
                        <Icon name="trash" size={18} />
                      </button>
                    </div>
                  </div>
                  {isPicture(item) && <Picture path={`${base}/${item._id}`} name={item.name} />}
                </li>
              ))}
            </ul>
          )}
          <AddAttachment busy={busy} onAdd={add} />
        </section>

        {task.delegations?.length > 0 && (
          <section>
            <h4 className="card-title mb-2 !text-sm">Handed over {plural(task.delegations.length, "time")}</h4>
            <ol className="space-y-2.5">
              {task.delegations.map((step, index) => (
                <li key={index} className="border-l-2 border-brand-200 pl-3 dark:border-brand-700">
                  <p className="text-ink-900 dark:text-white">{step.fromName} to <strong>{step.toName}</strong>, to finish by {shortDay(step.dueDate)}</p>
                  {step.note && <p className="break-words text-ink-700 dark:text-ink-200">{step.note}</p>}
                  <p className={muted}>{step.byName}, {dayOf(step.at)}{step.previousDueDate !== step.dueDate ? `. The end date was ${shortDay(step.previousDueDate)}` : ""}</p>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </Modal>
  );
}
