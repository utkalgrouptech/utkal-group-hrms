import { useState } from "react";
import api from "../../api/axios";
import { errorMessage, formatDay, weekday } from "../../utils/format";
import Modal from "../ui/Modal";
import Notice from "../ui/Notice";
import ShiftFields from "./ShiftFields";

// The duty of one person on one day.
export default function DutyDialog({ person, date, shifts, posts, onClose, onDone }) {
  const duty = person.duties[date];
  const known = shifts.some((shift) => shift._id === duty?.shift);
  const [form, setForm] = useState({
    shift: duty?.off ? "OFF" : known ? duty.shift : "",
    workMode: duty?.workMode || "ONSITE",
    post: duty?.post || "",
    note: duty?.note || "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async (values) => {
    try {
      setSaving(true);
      setError("");
      const { data } = await api.post("/duties/assign", {
        employees: [person.employee], startDate: date, endDate: date, replace: true, ...values,
      });
      await onDone(values.shift === "CLEAR" ? `Duty of ${person.employeeName} removed.` : data.message);
    } catch (err) {
      setError(errorMessage(err, "Could not save the duty."));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Duty"
      subtitle={`${person.employeeName} · ${weekday(date)}, ${formatDay(date)}`}
      footer={
        <>
          {duty && <button type="button" className="btn-bad mr-auto" disabled={saving} onClick={() => save({ shift: "CLEAR" })}>Remove</button>}
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button type="submit" form="duty-form" className="btn-primary" disabled={saving}>Save</button>
        </>
      }
    >
      <form id="duty-form" className="space-y-4" onSubmit={(event) => { event.preventDefault(); save(form); }}>
        {duty && !duty.off && !known && <Notice type="warning">Planned with a shift that was removed: {duty.shiftName}, {duty.startTime} to {duty.endTime}.</Notice>}
        <ShiftFields form={form} shifts={shifts} posts={posts} onChange={setForm} />
        <Notice>{error}</Notice>
      </form>
    </Modal>
  );
}
