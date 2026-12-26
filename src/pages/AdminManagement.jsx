import { useState } from "react";
import api from "../api/axios";
import AccountDialog from "../components/AccountDialog";
import ChartCard from "../components/charts/ChartCard";
import RankedBars from "../components/charts/RankedBars";
import ActionMenu from "../components/ui/ActionMenu";
import FormField from "../components/ui/FormField";
import Icon from "../components/ui/Icon";
import Notice from "../components/ui/Notice";
import PageHeader from "../components/ui/PageHeader";
import Pager from "../components/ui/Pager";
import Panel from "../components/ui/Panel";
import Person from "../components/ui/Person";
import Pill from "../components/ui/Pill";
import StatCard from "../components/ui/StatCard";
import { ROLES, ROLE_LABEL, useAuth } from "../context/AuthContext";
import { companyName } from "../data/companies";
import useApi from "../hooks/useApi";
import { daysBetween, errorMessage, plural, todayStr } from "../utils/format";

const PAGE_SIZE = 20;
const SHOWN = 6; // rows in each card before "Show all"
const LOW = 75; // less than this share of days marked on time is shown in orange

const indiaDay = (time) => new Date(time).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const daysSince = (time) => daysBetween(indiaDay(time), todayStr());

// The app started to record this in December 2026, so older ones are unknown.
const lastSignIn = (time) => {
  if (!time) return "Not recorded yet";
  const days = daysSince(time);
  if (days <= 0) return `Today, ${new Date(time).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`;
  if (days === 1) return "Yesterday";
  return days < 60 ? `${days} days ago` : `${Math.floor(days / 30)} months ago`;
};
const unused = (admin) => admin.isActive && admin.lastLoginAt && daysSince(admin.lastLoginAt) > 30;

export default function AdminManagement() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi("/admins");
  const { data: insights, error: insightsError, reload: reloadInsights } = useApi("/insights/accounts");
  const admins = data?.admins || [];

  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [allRates, setAllRates] = useState(false);
  const [allSites, setAllSites] = useState(false);
  const [dialog, setDialog] = useState(null); // the login to change, or what to start a new one from
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { type, text }

  const active = admins.filter((admin) => admin.isActive);
  const headOffice = active.filter((admin) => ["SUPER_ADMIN", "ADMIN"].includes(admin.role)).length;
  const accounts = active.filter((admin) => admin.role === "ACCOUNTS").length;
  const idle = admins.filter(unused).length;
  const disabled = admins.length - active.length;
  const onTime = insights?.onTime || [];
  const uncovered = insights?.sitesWithoutLogin || [];
  const sites = [
    ...admins.filter((admin) => admin.assignedSite).map((admin) => ({ company: admin.assignedCompany, clientSite: admin.assignedSite })),
    ...uncovered,
  ];

  const term = search.trim().toLowerCase();
  const listed = admins.filter(
    (admin) =>
      (!role || admin.role === role) &&
      (!status || (status === "UNUSED" ? unused(admin) : admin.isActive === (status === "ACTIVE"))) &&
      [admin.name, admin.email, admin.assignedSite, admin.assignedCompany && companyName(admin.assignedCompany)].some((text) =>
        String(text || "").toLowerCase().includes(term)
      )
  );
  const filter = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };

  const refresh = () => Promise.all([reload(), reloadInsights()]);
  const open = (account) => {
    setMessage(null);
    setDialog(account);
  };

  const toggle = async (admin) => {
    const confirmed = window.confirm(
      admin.isActive
        ? `Disable the login of ${admin.name}? They are signed out at once and cannot sign in until it is enabled again.`
        : `Enable the login of ${admin.name}? They can sign in again with their password.`
    );
    if (!confirmed) return;
    try {
      setBusy(true);
      setMessage(null);
      await api.patch(`/admins/${admin._id}`, { isActive: !admin.isActive });
      await refresh();
      setMessage({ type: "success", text: `The login of ${admin.name} is ${admin.isActive ? "disabled" : "enabled"}.` });
    } catch (err) {
      setMessage({ type: "error", text: errorMessage(err, "Could not change the login.") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Admin Management" subtitle="Logins for Head Office, Accounts and Site HR.">
        <button type="button" className="btn-primary" onClick={() => open({})}>
          <Icon name="plus" size={16} /> Create login
        </button>
      </PageHeader>

      <Notice>{error || insightsError}</Notice>
      <Notice type={message?.type}>{message?.text}</Notice>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Logins" value={data && active.length} note={data && [`${headOffice} Head Office`, accounts && `${accounts} Accounts`, `${active.length - headOffice - accounts} Site HR`].filter(Boolean).join(", ")} icon="user-cog" />
        <StatCard label="Sites without a login" value={insights && uncovered.length} note={insights && (uncovered.length ? "No Site HR marks attendance" : "Every site has one")} tone={uncovered.length ? "bad" : "good"} icon="alert" />
        <StatCard label="Not used in 30 days" value={data && idle} note={idle ? "Check if still needed" : "None"} tone={idle ? "warn" : undefined} icon="clock" />
        <StatCard label="Disabled" value={data && disabled} note="Cannot sign in" icon="x" />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <ChartCard
          title="Attendance marked on time"
          subtitle="By noon the next day, last 30 days. Lowest first."
          columns={["Site HR", "On time"]}
          rows={onTime.map((row) => [`${row.name}, ${row.site}`, `${row.rate}%`])}
          empty={insights ? "Shown once a Site HR has employees." : "Loading..."}
        >
          <RankedBars
            max={100}
            rows={(allRates ? onTime : onTime.slice(0, SHOWN)).map((row) => ({ key: row.id, name: `${row.name}, ${row.site}`, value: row.rate, text: `${row.rate}%`, alert: row.rate < LOW }))}
          />
          {onTime.length > SHOWN && (
            <button type="button" className="btn-ghost mt-3 w-full" onClick={() => setAllRates(!allRates)}>
              {allRates ? "Show less" : `Show all ${onTime.length}`}
            </button>
          )}
        </ChartCard>

        <Panel title="Sites that need a login" subtitle="Employees with no Site HR">
          {uncovered.length ? (
            <>
              <ul className="divide-y divide-ink-100 border-t border-ink-100 dark:divide-ink-800 dark:border-ink-800">
                {(allSites ? uncovered : uncovered.slice(0, SHOWN)).map((site) => (
                  <li key={`${site.company} ${site.clientSite}`} className="flex items-center justify-between gap-3 py-2.5">
                    <Person name={site.clientSite || "No site name"} detail={`${companyName(site.company)}, ${plural(site.employees, "employee")}`} />
                    <button type="button" className="btn-soft shrink-0" aria-label={`Create login for ${site.clientSite}`} onClick={() => open({ assignedCompany: site.company, assignedSite: site.clientSite })}>
                      Create login
                    </button>
                  </li>
                ))}
              </ul>
              {uncovered.length > SHOWN && (
                <button type="button" className="btn-ghost mt-2 w-full" onClick={() => setAllSites(!allSites)}>
                  {allSites ? "Show less" : `Show all ${uncovered.length}`}
                </button>
              )}
            </>
          ) : (
            <p className="rounded-lg bg-brand-50/60 px-6 py-8 text-center text-sm text-ink-500 dark:bg-ink-800/40 dark:text-ink-300">
              {insights ? "Every site with employees has a Site HR login." : "Loading..."}
            </p>
          )}
        </Panel>
      </div>

      <section className="card">
        <div className="flex flex-wrap items-end gap-2.5 p-5">
          <FormField label="Search" type="search" className="min-w-[200px] flex-1" placeholder="Name, email or site" value={search} onChange={filter(setSearch)} />
          <FormField label="Role" className="w-[140px]" value={role} onChange={filter(setRole)}>
            <option value="">All roles</option>
            <option value="ADMIN">HQ Admin</option>
            <option value="ACCOUNTS">Accounts</option>
            <option value="HR">Site HR</option>
          </FormField>
          <FormField label="Status" className="w-[170px]" value={status} onChange={filter(setStatus)}>
            <option value="">All</option>
            <option value="ACTIVE">Active</option>
            <option value="DISABLED">Disabled</option>
            <option value="UNUSED">Not used in 30 days</option>
          </FormField>
        </div>
        <div className="relative overflow-x-auto">
          <table className="table-cards w-full min-w-[880px] text-sm">
            <thead>
              <tr className="table-head">
                <th className="px-5 py-3">Name</th>
                <th className="px-3 py-3">Role</th>
                <th className="px-3 py-3">Company and site</th>
                <th className="px-3 py-3">Last sign-in</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {listed.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((admin) => (
                <tr key={admin._id} className="table-row">
                  <td className="px-5 py-2.5"><Person name={admin.name} detail={admin.email} /></td>
                  <td className="whitespace-nowrap px-3 py-2.5">{ROLE_LABEL[admin.role]}</td>
                  <td className="px-3 py-2.5 text-[13px]">
                    {admin.role === "HR" ? <>{companyName(admin.assignedCompany)}<br />{admin.assignedSite || "—"}</> : "Head Office"}
                  </td>
                  <td data-label="Last sign-in" className="whitespace-nowrap px-3 py-2.5">{lastSignIn(admin.lastLoginAt)}</td>
                  <td className="px-3 py-2.5"><Pill tone={admin.isActive ? "green" : "gray"}>{admin.isActive ? "Active" : "Disabled"}</Pill></td>
                  <td className="px-5 py-2.5">
                    <div className="flex items-center justify-end gap-1">
                      <button type="button" className="btn-soft" aria-label={`Edit login of ${admin.name}`} onClick={() => open(admin)}>Edit</button>
                      <ActionMenu
                        label={`More for ${admin.name}`}
                        items={[{ label: admin.isActive ? "Disable login" : "Enable login", icon: admin.isActive ? "x" : "check", danger: admin.isActive, disabled: busy, onClick: () => toggle(admin) }]}
                      />
                    </div>
                  </td>
                </tr>
              ))}
              {!listed.length && !error && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-ink-500 dark:text-ink-300">{loading ? "Loading..." : admins.length ? "No logins match." : "No logins yet."}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager page={page} limit={PAGE_SIZE} total={listed.length} onChange={setPage} />
      </section>

      {dialog && (
        <AccountDialog
          account={dialog}
          sites={sites}
          canAddHQ={user.role === ROLES.SUPER_ADMIN}
          onClose={() => setDialog(null)}
          onDone={async (text) => {
            await refresh();
            setDialog(null);
            setMessage({ type: "success", text });
          }}
        />
      )}
    </div>
  );
}
