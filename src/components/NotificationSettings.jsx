import { useEffect, useState } from "react";
import api from "../api/axios";
import { HQ_ROLES, ROLES } from "../context/AuthContext";
import useApi from "../hooks/useApi";
import { errorMessage } from "../utils/format";
import Notice from "./ui/Notice";
import Panel from "./ui/Panel";
import Switch from "./ui/Switch";

const allChoices = (isHQ) => [
  ["applications", "Joining applications", isHQ ? "Applications waiting for verification" : "Applications HQ sent back for correction"],
  ["leaveRequests", "Leave", isHQ ? "Leave requests waiting for your decision" : "Your leave requests that HQ decided this week"],
  ["attendanceAlerts", "Attendance", "Attendance not marked today or yesterday, and missing check-out times"],
  ["payrollReminders", "Payroll", isHQ ? "Draft and unpaid payslips, and unfinished settlements" : "New payslips for your site"],
  ["payRequests", "Overtime and deductions", isHQ ? "Overtime, fines and advances waiting for your decision" : "Overtime and deductions that HQ decided this week"],
];
const choices = (role) =>
  role === ROLES.ACCOUNTS
    ? [["payrollReminders", "Payments", "Salaries and settlements that are ready to be paid"]]
    : allChoices(HQ_ROLES.includes(role));

export default function NotificationSettings({ role }) {
  const { data, error: loadError } = useApi("/notifications");
  const [values, setValues] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (data) setValues(data.preferences);
  }, [data]);

  const toggle = async (key) => {
    const next = { ...values, [key]: !values[key] };
    try {
      setSaving(true);
      setError("");
      const response = await api.put("/notifications/preferences", next);
      setValues(response.data.preferences);
    } catch (err) {
      setError(errorMessage(err, "Could not save your choice."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel title="Notifications" subtitle="What the bell at the top shows you. Saved at once to your account.">
      <Notice>{loadError || error}</Notice>
      {values && (
        <div className="space-y-5">
          {choices(role).map(([key, label, detail]) => (
            <Switch key={key} label={label} detail={detail} checked={values[key]} disabled={saving} onChange={() => toggle(key)} />
          ))}
        </div>
      )}
    </Panel>
  );
}
