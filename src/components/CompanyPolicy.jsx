import { useEffect, useState } from "react";
import api from "../api/axios";
import useApi from "../hooks/useApi";
import { errorMessage } from "../utils/format";
import FormField from "./ui/FormField";
import Notice from "./ui/Notice";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function CompanyPolicy() {
  const { data, error: loadError } = useApi("/policy");
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (!data) return;
    const { leavePerMonth, carryForward, weeklyOffDay } = data.policy;
    setForm({ leavePerMonth, carryForward: String(carryForward), weeklyOffDay: String(weeklyOffDay ?? "") });
  }, [data]);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (event) => {
    event.preventDefault();
    try {
      setSaving(true);
      setMessage(null);
      const response = await api.put("/policy", {
        leavePerMonth: Number(form.leavePerMonth),
        carryForward: form.carryForward === "true",
        weeklyOffDay: form.weeklyOffDay === "" ? null : Number(form.weeklyOffDay),
      });
      setMessage({ type: "success", text: response.data.message });
    } catch (err) {
      setMessage({ type: "error", text: errorMessage(err, "Could not save the policy.") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card p-6">
      <h3 className="card-title mb-1">Company policy</h3>
      <p className="mb-4 text-xs text-ink-500 dark:text-ink-400">
        Used for every company in the group. Leave already approved does not change.
      </p>
      <Notice>{loadError}</Notice>
      {form && (
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Paid leave each month (days)"
              type="number" min="0" max="10" step="0.5" required
              hint="Shared by earned, sick and casual leave."
              value={form.leavePerMonth}
              onChange={set("leavePerMonth")}
            />
            <FormField
              label="Unused leave"
              hint={form.carryForward === "true" ? "It ends on 31 December." : "It ends with each month."}
              value={form.carryForward}
              onChange={set("carryForward")}
            >
              <option value="true">Carries forward to the next month</option>
              <option value="false">Does not carry forward</option>
            </FormField>
            <FormField
              label="Weekly off"
              hint="Filled in on the Attendance page that day. HR can still change it."
              value={form.weeklyOffDay}
              onChange={set("weeklyOffDay")}
            >
              <option value="">Different for each person</option>
              {DAYS.map((name, index) => <option key={name} value={index}>{name}</option>)}
            </FormField>
          </div>
          <Notice type={message?.type}>{message?.text}</Notice>
          <button className="btn-primary" type="submit" disabled={saving}>Save company policy</button>
        </form>
      )}
    </section>
  );
}
