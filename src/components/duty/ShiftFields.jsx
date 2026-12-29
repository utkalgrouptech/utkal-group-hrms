import { WORK_MODES } from "../../data/workOptions";
import FormField from "../ui/FormField";

const place = "duty-posts";

// Shift, work mode, place and note: the same questions for one day or for many.
export default function ShiftFields({ form, shifts, posts, clearLabel, onChange }) {
  const set = (key) => (event) => onChange({ ...form, [key]: event.target.value });
  const working = !["OFF", "CLEAR"].includes(form.shift);

  return (
    <>
      <FormField label="Duty" required value={form.shift} onChange={set("shift")}>
        <option value="">Choose a shift</option>
        {shifts.map((shift) => (
          <option key={shift._id} value={shift._id}>
            {shift.name}, {shift.startTime} to {shift.endTime}{shift.endTime < shift.startTime ? " (next day)" : ""}
          </option>
        ))}
        <option value="OFF">Weekly off</option>
        {clearLabel && <option value="CLEAR">{clearLabel}</option>}
      </FormField>
      {working && (
        <FormField label="Work mode" required value={form.workMode} onChange={set("workMode")}>
          {Object.entries(WORK_MODES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </FormField>
      )}
      {working && (
        <div>
          <FormField label="Duty place (optional)" placeholder="Such as Main gate" list={place} maxLength={80} value={form.post} onChange={set("post")} />
          <datalist id={place}>{posts.map((post) => <option key={post} value={post} />)}</datalist>
        </div>
      )}
      {form.shift !== "CLEAR" && (
        <FormField label="Note (optional)" maxLength={200} value={form.note} onChange={set("note")} />
      )}
    </>
  );
}
