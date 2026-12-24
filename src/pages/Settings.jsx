import PageHeader from "../components/ui/PageHeader";
import { useAuth, ROLES, ROLE_LABEL } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import EmployeeCodeSettings from "../components/EmployeeCodeSettings";
import ChangePassword from "../components/ChangePassword";
import CompanyPolicy from "../components/CompanyPolicy";
import NotificationSettings from "../components/NotificationSettings";

export default function Settings() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isHQ = user.role !== ROLES.HR;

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
            To change your name or email, or if you forgot your password, contact your{" "}
            {user.role === ROLES.HR ? "HQ Admin or Super Admin" : "Super Admin"}.
          </p>
        )}
        <ChangePassword />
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

      <NotificationSettings isHQ={isHQ} />

      {isHQ && <CompanyPolicy />}
      {isHQ && <EmployeeCodeSettings />}
    </div>
  );
}
