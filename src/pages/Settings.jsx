import { useState } from "react";
import ChangePassword from "../components/ChangePassword";
import CompanyPolicy from "../components/CompanyPolicy";
import EmployeeCodeSettings from "../components/EmployeeCodeSettings";
import Holidays from "../components/Holidays";
import NotificationSettings from "../components/NotificationSettings";
import PayrollRules from "../components/PayrollRules";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Person from "../components/ui/Person";
import Switch from "../components/ui/Switch";
import { ROLES, ROLE_LABEL, isHQ as checkHQ, useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

function Account({ user }) {
  return (
    <>
      <Panel title="Account" subtitle="The account you are signed in with">
        <Person name={user.name} detail={ROLE_LABEL[user.role]} />
        {user.role !== ROLES.SUPER_ADMIN && (
          <p className="mt-4 text-[13px] text-ink-500 dark:text-ink-300">
            To change your name or email, or if you forgot your password, contact your{" "}
            {user.role === ROLES.HR ? "HQ Admin or Super Admin" : "Super Admin"}.
          </p>
        )}
      </Panel>
      <ChangePassword />
    </>
  );
}

function Appearance() {
  const { theme, toggleTheme } = useTheme();
  return (
    <Panel title="Appearance" subtitle="How Utkal Group HRMS looks on this device">
      <Switch label="Dark mode" detail="Saved at once" checked={theme === "dark"} onChange={toggleTheme} />
    </Panel>
  );
}

export default function Settings() {
  const { user } = useAuth();
  const isHQ = checkHQ(user);
  const sections = [
    ...(isHQ
      ? [
          ["policy", "Company policy", <CompanyPolicy />],
          ["holidays", "Holidays", <Holidays />],
          ["rules", "Payroll rules", <PayrollRules />],
          ["ids", "Employee ID formats", <EmployeeCodeSettings />],
        ]
      : []),
    ["notifications", "Notifications", <NotificationSettings role={user.role} />],
    ["password", "Account and password", <Account user={user} />],
    ["appearance", "Appearance", <Appearance />],
  ];
  const [open, setOpen] = useState(sections[0][0]);

  return (
    <div className="space-y-5">
      <PageHeader title="Settings" subtitle={isHQ ? "Rules for the whole group and your own choices." : "Your own choices."} />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <nav aria-label="Settings" className="card flex gap-0.5 overflow-x-auto p-2 lg:flex-col">
          {sections.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-current={open === key ? "page" : undefined}
              onClick={() => setOpen(key)}
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-[9px] px-3.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 ${
                open === key
                  ? "bg-brand-50 font-semibold text-brand-700 dark:bg-ink-800 dark:text-white"
                  : "font-medium text-ink-600 hover:bg-ink-50 dark:text-ink-300 dark:hover:bg-ink-800/60"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="min-w-0 max-w-4xl space-y-4">{sections.find(([key]) => key === open)[2]}</div>
      </div>
    </div>
  );
}
