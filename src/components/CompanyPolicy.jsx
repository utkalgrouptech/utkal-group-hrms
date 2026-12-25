import { useEffect, useState } from "react";
import api from "../api/axios";
import useApi from "../hooks/useApi";
import { errorMessage, plural } from "../utils/format";
import FormField from "./ui/FormField";
import Notice from "./ui/Notice";
import Panel from "./ui/Panel";
import Tabs from "./ui/Tabs";

const DAYS = [["1", "Mon"], ["2", "Tue"], ["3", "Wed"], ["4", "Thu"], ["5", "Fri"], ["6", "Sat"], ["0", "Sun"], ["", "Different for each person"]];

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

  const set = (key, value) => {
    setMessage(null);
    setForm({ ...form, [key]: value });
  };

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

  if (!form) return <Notice>{loadError}</Notice>;

  const yearly = Number(form.leavePerMonth) * 12;
  const example =
    form.carryForward === "true"
      ? yearly >= 3
        ? `Example: someone who joined in January and took 3 days has ${plural(yearly - 3, "paid day")} left in December.`
        : `Example: someone who joined in January has earned ${plural(yearly, "paid day")} by December.`
      : `Example: everyone has ${plural(Number(form.leavePerMonth), "paid day")} each month. Days not used end with the month.`;

  return (
    <form onSubmit={submit} className="space-y-4">
      <Panel title="Leave" subtitle="Used for every company in the group. Leave already approved does not change.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Paid leave each month (days)"
            type="number" min="0" max="10" step="0.5" required
            hint="Shared by earned, sick and casual leave"
            value={form.leavePerMonth}
            onChange={(event) => set("leavePerMonth", event.target.value)}
          />
          <FormField label="Unused leave" value={form.carryForward} onChange={(event) => set("carryForward", event.target.value)}>
            <option value="true">Carries forward until December</option>
            <option value="false">Ends with each month</option>
          </FormField>
        </div>
        <p className="mt-4 rounded-[10px] bg-brand-50 px-4 py-3.5 text-sm text-brand-700 dark:bg-ink-800 dark:text-ink-100">{example}</p>
      </Panel>
      <Panel title="Weekly off" subtitle="Filled in on the Attendance page that day. HR can still change it.">
        <Tabs tabs={DAYS} value={form.weeklyOffDay} onChange={(value) => set("weeklyOffDay", value)} />
      </Panel>
      <Notice type={message?.type}>{message?.text}</Notice>
      <button className="btn-primary" type="submit" disabled={saving}>{saving ? "Saving..." : "Save company policy"}</button>
    </form>
  );
}
