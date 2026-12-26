import { useEffect, useState } from "react";
import api from "../api/axios";
import useApi from "../hooks/useApi";
import { errorMessage, inr, plural } from "../utils/format";
import FormField from "./ui/FormField";
import Notice from "./ui/Notice";
import Panel from "./ui/Panel";
import Switch from "./ui/Switch";
import Tabs from "./ui/Tabs";

const OVERTIME = [
  ["normalHours", "Normal hours in a day", { min: 4, max: 12, step: 0.5, hint: "Used where no duty is planned" }],
  ["breakMinutes", "Break (minutes)", { min: 0, max: 180, step: 1, hint: "Not counted as work" }],
  ["overtimeFrom", "Counts after (minutes)", { min: 15, max: 240, step: 1, hint: "Shorter extra time is ignored" }],
  ["overtimeRate", "Times the hourly pay", { min: 1, max: 3, step: 0.05, hint: "The law asks for at least 2" }],
];
const DAYS = [["1", "Mon"], ["2", "Tue"], ["3", "Wed"], ["4", "Thu"], ["5", "Fri"], ["6", "Sat"], ["0", "Sun"], ["", "Different for each person"]];

export default function CompanyPolicy() {
  const { data, error: loadError } = useApi("/policy");
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (!data) return;
    const { carryForward, weeklyOffDay, leaveCountsOffDays, ...rest } = data.policy;
    setForm({ ...rest, carryForward: String(carryForward), weeklyOffDay: String(weeklyOffDay ?? ""), leaveCountsOffDays: String(leaveCountsOffDays) });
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
        leaveCountsOffDays: form.leaveCountsOffDays === "true",
        ...Object.fromEntries([...OVERTIME.map(([key]) => key), "overtimeDays"].map((key) => [key, Number(form[key])])),
        overtimeBase: form.overtimeBase,
        autoPayslips: form.autoPayslips,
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
          <FormField label="Days off inside a leave" className="sm:col-span-2" value={form.leaveCountsOffDays} onChange={(event) => set("leaveCountsOffDays", event.target.value)}>
            <option value="true">Count as leave: Saturday to Monday is 3 days</option>
            <option value="false">Do not count: weekly offs and holidays are left out</option>
          </FormField>
        </div>
        <p className="mt-4 rounded-[10px] bg-brand-50 px-4 py-3.5 text-sm text-brand-700 dark:bg-ink-800 dark:text-ink-100">{example}</p>
      </Panel>
      <Panel title="Weekly off" subtitle="Filled in on the Attendance page that day. HR can still change it.">
        <Tabs tabs={DAYS} value={form.weeklyOffDay} onChange={(value) => set("weeklyOffDay", value)} />
      </Panel>
      <Panel title="Overtime" subtitle="How extra hours are found in attendance and paid.">
        <div className="grid gap-4 sm:grid-cols-2">
          {OVERTIME.map(([key, label, props]) => (
            <FormField key={key} label={label} type="number" required {...props} value={form[key]} onChange={(event) => set(key, event.target.value)} />
          ))}
          <FormField label="Hourly pay is worked out from" value={form.overtimeBase} onChange={(event) => set("overtimeBase", event.target.value)}>
            <option value="GROSS">Full salary (basic, HRA and allowances)</option>
            <option value="BASIC">Basic salary only</option>
          </FormField>
          <FormField label="Working days in a month" value={form.overtimeDays} onChange={(event) => set("overtimeDays", event.target.value)}>
            {[26, 30, ...(["26", "30", "0"].includes(String(form.overtimeDays)) ? [] : [form.overtimeDays])].map((count) => <option key={count} value={count}>{count} days</option>)}
            <option value="0">Days in that month</option>
          </FormField>
        </div>
        <p className="mt-4 rounded-[10px] bg-brand-50 px-4 py-3.5 text-sm text-brand-700 dark:bg-ink-800 dark:text-ink-100">
          Example: with a {form.overtimeBase === "BASIC" ? "basic" : "full"} salary of ₹15,600, one hour of overtime in a 30-day month pays{" "}
          {inr(Math.round((15600 / (Number(form.overtimeDays) || 30) / Number(form.normalHours || 8)) * Number(form.overtimeRate)))}.
        </p>
      </Panel>
      <Panel title="Payslips">
        <Switch
          label="Make draft payslips by themselves"
          detail="On the first days of a month for the month before. HQ still checks and finalizes them."
          checked={form.autoPayslips}
          onChange={() => set("autoPayslips", !form.autoPayslips)}
        />
      </Panel>
      <Notice type={message?.type}>{message?.text}</Notice>
      <button className="btn-primary" type="submit" disabled={saving}>{saving ? "Saving..." : "Save company policy"}</button>
    </form>
  );
}
