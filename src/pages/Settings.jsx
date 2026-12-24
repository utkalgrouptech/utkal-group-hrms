import { useState } from "react";
import PageHeader from "../components/ui/PageHeader";
import { useAuth, ROLES, ROLE_LABEL } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import EmployeeCodeSettings from "../components/EmployeeCodeSettings";

const NOTIF_KEY = "hr-dashboard:notifications";
const COMPANY_KEY = "hr-dashboard:company";

function loadJSON(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch {
    return fallback;
  }
}

export default function Settings() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isHQ = user.role !== ROLES.HR;

  const [notifications, setNotifications] = useState(() =>
    loadJSON(NOTIF_KEY, {
      leaveRequests: true,
      attendanceAlerts: true,
      payrollReminders: false,
      productUpdates: true,
    })
  );

  const [company, setCompany] = useState(() =>
    loadJSON(COMPANY_KEY, {
      name: "Utkal Group",
      workWeek: "Monday – Saturday",
      annualLeaveDays: 21,
      sickLeaveDays: 14,
    })
  );

  const [savedNotif, setSavedNotif] = useState(false);
  const [savedCompany, setSavedCompany] = useState(false);

  function toggleNotif(key) {
    setNotifications((n) => ({ ...n, [key]: !n[key] }));
  }

  function saveNotifications() {
    localStorage.setItem(NOTIF_KEY, JSON.stringify(notifications));
    setSavedNotif(true);
    setTimeout(() => setSavedNotif(false), 1800);
  }

  function saveCompany(e) {
    e.preventDefault();
    localStorage.setItem(COMPANY_KEY, JSON.stringify(company));
    setSavedCompany(true);
    setTimeout(() => setSavedCompany(false), 1800);
  }

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" subtitle="Your account, appearance and company set-up." />

      {/* Account */}
      <section className="card p-6">
        <h3 className="card-title mb-1">Account</h3>
        <p className="text-xs text-ink-500 dark:text-ink-400 mb-4">
          The account you are signed in with.
        </p>
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-gradient text-white font-semibold">
            {user.name[0]}
          </span>
          <div>
            <p className="text-sm font-medium text-ink-800 dark:text-ink-100">{user.name}</p>
            <p className="text-xs text-ink-400">
              {ROLE_LABEL[user.role]}
            </p>
          </div>
        </div>
        {user.role !== ROLES.SUPER_ADMIN && (
          <p className="mt-4 text-xs text-ink-400">
            To change your name or password, contact your{" "}
            {user.role === ROLES.HR ? "HQ Admin or Super Admin" : "Super Admin"}.
          </p>
        )}
      </section>

      {/* Appearance */}
      <section className="card p-6">
        <h3 className="card-title mb-1">Appearance</h3>
        <p className="text-xs text-ink-500 dark:text-ink-400 mb-4">
          Choose how Utkal Group HRMS looks on your device.
        </p>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-ink-800 dark:text-ink-100">Dark mode</p>
            <p className="text-xs text-ink-400 mt-0.5">
              Currently {theme === "dark" ? "on" : "off"} · saved automatically
            </p>
          </div>
          <button
            role="switch"
            aria-checked={theme === "dark"}
            onClick={toggleTheme}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
              theme === "dark" ? "bg-brand-600 dark:bg-brand-500" : "bg-ink-200 dark:bg-ink-700"
            }`}
          >
            <span
              className={`absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                theme === "dark" ? "translate-x-5" : "translate-x-0.5"
              }`}
            />
          </button>
        </div>
      </section>

      {/* Notifications */}
      <section className="card p-6">
        <div className="flex items-center justify-between mb-1">
          <h3 className="card-title">Notifications</h3>
          {savedNotif && <span className="text-xs text-brand-600 dark:text-brand-400">Saved</span>}
        </div>
        <p className="text-xs text-ink-500 dark:text-ink-400 mb-4">
          Choose what you want to be notified about. Saved in this browser only — notifications are not sent yet.
        </p>
        <div className="space-y-4">
          <ToggleRow
            label="Leave request updates"
            desc="New requests to review, or updates to your own requests"
            checked={notifications.leaveRequests}
            onChange={() => toggleNotif("leaveRequests")}
          />
          <ToggleRow
            label="Attendance alerts"
            desc="Late check-ins and missed check-outs"
            checked={notifications.attendanceAlerts}
            onChange={() => toggleNotif("attendanceAlerts")}
          />
          <ToggleRow
            label="Payroll reminders"
            desc="Upcoming payroll runs and payslip availability"
            checked={notifications.payrollReminders}
            onChange={() => toggleNotif("payrollReminders")}
          />
          <ToggleRow
            label="Product updates"
            desc="Occasional news about new HRMS features"
            checked={notifications.productUpdates}
            onChange={() => toggleNotif("productUpdates")}
          />
        </div>
        <button className="btn-primary mt-5" onClick={saveNotifications}>Save preferences</button>
      </section>

      {/* Company settings — HQ only */}
      {isHQ && (
        <section className="card p-6">
          <div className="flex items-center justify-between mb-1">
            <h3 className="card-title">Company policy</h3>
            {savedCompany && <span className="text-xs text-brand-600 dark:text-brand-400">Saved</span>}
          </div>
          <p className="text-xs text-ink-500 dark:text-ink-400 mb-4">
            Visible to HQ only. Saved in this browser only — not yet used in attendance or leave calculations.
          </p>
          <form onSubmit={saveCompany} className="space-y-4">
            <div>
              <label className="label">Company name</label>
              <input
                className="input"
                value={company.name}
                onChange={(e) => setCompany({ ...company, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Work week</label>
                <input
                  className="input"
                  value={company.workWeek}
                  onChange={(e) => setCompany({ ...company, workWeek: e.target.value })}
                />
              </div>
              <div />
              <div>
                <label className="label">Annual leave days / year</label>
                <input
                  type="number"
                  className="input"
                  value={company.annualLeaveDays}
                  onChange={(e) => setCompany({ ...company, annualLeaveDays: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="label">Sick leave days / year</label>
                <input
                  type="number"
                  className="input"
                  value={company.sickLeaveDays}
                  onChange={(e) => setCompany({ ...company, sickLeaveDays: Number(e.target.value) })}
                />
              </div>
            </div>
            <button className="btn-primary" type="submit">Save company policy</button>
          </form>
        </section>
      )}

      {isHQ && <EmployeeCodeSettings />}
    </div>
  );
}

function ToggleRow({ label, desc, checked, onChange }) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm font-medium text-ink-800 dark:text-ink-100">{label}</p>
        <p className="text-xs text-ink-400 mt-0.5">{desc}</p>
      </div>
      <button
        role="switch"
        aria-checked={checked}
        onClick={onChange}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
          checked ? "bg-brand-600 dark:bg-brand-500" : "bg-ink-200 dark:bg-ink-700"
        }`}
      >
        <span
          className={`absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0.5"
          }`}
        />
      </button>
    </div>
  );
}
