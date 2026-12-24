import { useEffect, useState } from "react";
import api from "../api/axios";
import useApi from "../hooks/useApi";
import { errorMessage } from "../utils/format";
import Notice from "./ui/Notice";

const choices = (isHQ) => [
  ["applications", "Joining applications", isHQ ? "Applications waiting for verification" : "Applications HQ sent back for correction"],
  ["leaveRequests", "Leave", isHQ ? "Leave requests waiting for your decision" : "Your leave requests that HQ decided this week"],
  ["attendanceAlerts", "Attendance", "Attendance not marked today or yesterday, and missing check-out times"],
  ["payrollReminders", "Payroll", isHQ ? "Draft and unpaid payslips, and unfinished settlements" : "New payslips for your site"],
];

export default function NotificationSettings({ isHQ }) {
  const { data, error: loadError } = useApi("/notifications");
  const [values, setValues] = useState(null);
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (data) setValues(data.preferences);
  }, [data]);

  // Saved at once, like the dark mode switch.
  const toggle = async (key) => {
    const next = { ...values, [key]: !values[key] };
    try {
      setSaving(key);
      setError("");
      const response = await api.put("/notifications/preferences", next);
      setValues(response.data.preferences);
    } catch (err) {
      setError(errorMessage(err, "Could not save your choice."));
    } finally {
      setSaving("");
    }
  };

  return (
    <section className="card p-6">
      <h3 className="card-title mb-1">Notifications</h3>
      <p className="mb-4 text-xs text-ink-500 dark:text-ink-400">
        Choose what the bell at the top shows you. Saved to your account.
      </p>
      <Notice>{loadError || error}</Notice>
      {values && (
        <div className="space-y-4">
          {choices(isHQ).map(([key, label, text]) => (
            <div key={key} className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-ink-800 dark:text-ink-100">{label}</p>
                <p className="mt-0.5 text-xs text-ink-400">{text}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={values[key]}
                aria-label={label}
                disabled={Boolean(saving)}
                onClick={() => toggle(key)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                  values[key] ? "bg-brand-600 dark:bg-brand-500" : "bg-ink-200 dark:bg-ink-700"
                }`}
              >
                <span
                  className={`absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    values[key] ? "translate-x-5" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
