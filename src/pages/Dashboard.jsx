import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ROLES, useAuth } from "../context/AuthContext";
import useApi from "../hooks/useApi";
import ChartCard from "../components/charts/ChartCard";
import ColumnChart from "../components/charts/ColumnChart";
import RankedBars from "../components/charts/RankedBars";
import TrendChart from "../components/charts/TrendChart";
import { shortRupees } from "../components/charts/chartTheme";
import CompanySelect from "../components/ui/CompanySelect";
import Icon from "../components/ui/Icon";
import Notice from "../components/ui/Notice";
import StatCard from "../components/ui/StatCard";
import { companyName } from "../data/companies";
import { formatDay, inr, todayStr } from "../utils/format";
import plantPhoto from "../assets/brochure-plant.webp";

const STATUS_ITEMS = [
  { key: "PRESENT", label: "Present", bar: "bg-accent-green" },
  { key: "ABSENT", label: "Absent", bar: "bg-red-600" },
  { key: "HALF_DAY", label: "Half Day", bar: "bg-accent-orange" },
  { key: "LEAVE", label: "On Leave", bar: "bg-brand-500 dark:bg-brand-400" },
  { key: "WEEKLY_OFF", label: "Weekly Off", bar: "bg-ink-400" },
];

const VERIFICATION_CARDS = [
  ["submitted", "Pending Verifications", "Applications awaiting HQ verification", "send", "orange"],
  ["documentsToReview", "Documents to Review", "Uploaded documents awaiting review", "file", "blue"],
  ["rejectedDocuments", "Rejected Documents", "Documents requiring correction", "alert", "red"],
  ["recentlyVerified", "Recently Verified", "Applications verified in last 7 days", "clipboard-check", "green"],
];

const PIPELINE = [
  ["DRAFT", "Draft"],
  ["SUBMITTED", "Submitted"],
  ["UNDER_VERIFICATION", "Under verification"],
  ["CORRECTION_REQUIRED", "Correction required"],
];

const monthDate = (month) => new Date(`${month}-01T00:00:00`);
const shortMonth = (month) => monthDate(month).toLocaleDateString("en-IN", { month: "short" });
const fullMonth = (month) =>
  monthDate(month).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const shortDay = (date) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const percent = (rate) => (rate === null ? "—" : `${rate}%`);
const people = (count) => `${count} ${count === 1 ? "person" : "people"}`;

// The longest bars, with the rest added up.
const topRows = (list, size, label = (name) => name) => {
  const rows = list.map(({ name, count }) => ({ key: name, name: label(name), value: count }));
  if (rows.length <= size) return rows;
  const rest = rows.slice(size - 1);
  return [
    ...rows.slice(0, size - 1),
    {
      key: "others",
      noBar: true,
      name: `${rest.length} others`,
      value: rest.reduce((sum, row) => sum + row.value, 0),
    },
  ];
};

const asRows = (list, label = (name) => name) => list.map(({ name, count }) => [label(name), count]);

const eventText = (event) =>
  ({
    BIRTHDAY: "Birthday",
    ANNIVERSARY: `${event.years} year${event.years === 1 ? "" : "s"} with the group`,
    EXPIRY: `${event.document} ${event.date < todayStr() ? "expired" : "expires"}`,
  })[event.type];
const EVENT_ICONS = { BIRTHDAY: "cake", ANNIVERSARY: "calendar", EXPIRY: "alert" };

function PeopleList({ title, subtitle, items, empty }) {
  return (
    <section className="card min-w-0 p-6">
      <h2 className="card-title">{title}</h2>
      <p className="mb-4 mt-1 text-xs text-ink-500 dark:text-ink-300">{subtitle}</p>
      <ul className="max-h-72 space-y-3 overflow-y-auto">
        {items.map((item) => (
          <li key={`${item.employeeId}-${item.text}`} className="flex items-start gap-3 text-sm">
            <Icon name={item.icon} className="mt-0.5 shrink-0 text-brand-600 dark:text-brand-300" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-ink-800 dark:text-ink-100">{item.name}</span>
              <span className="block text-xs text-ink-500 dark:text-ink-300">{item.text}</span>
            </span>
            <span className="shrink-0 text-xs text-ink-500 dark:text-ink-300">{item.when}</span>
          </li>
        ))}
      </ul>
      {items.length === 0 && (
        <p className="py-8 text-center text-sm text-ink-500 dark:text-ink-300">{empty}</p>
      )}
    </section>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isHQ = user?.role !== ROLES.HR;

  const [company, setCompany] = useState("");
  const query = company ? `?company=${company}` : "";
  const { data, error, loading, reload } = useApi(`/dashboard${query}`);
  const verification = useApi(isHQ ? `/employees/verification-stats${query}` : null);

  const refresh = () => Promise.all([reload(), verification.reload()]);

  if (!data && loading) {
    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
        <p className="mt-3 text-sm text-ink-500 dark:text-ink-400">Loading dashboard...</p>
      </div>
    );
  }

  const { totals, todaySummary: today } = data || {};
  const checks = verification.data && {
    ...verification.data,
    submitted: verification.data.byStatus.SUBMITTED,
  };
  const joinedOrLeft = data?.workforce.some((row) => row.joined || row.left);
  const paid = data?.payroll?.filter((row) => row.final || row.draft) || [];
  const leaveMonths = data?.leaveDays.some((row) => row.paid || row.unpaid) ? data.leaveDays : [];
  const trend = data?.attendanceTrend.filter((row) => row.rate !== null) || [];
  const pipeline = PIPELINE.map(([status, name]) => ({
    key: status,
    name,
    value: data?.pipeline[status] || 0,
    to: `/employees?status=${status}`,
  }));
  const lastPayroll = data?.payroll?.at(-2);

  return (
    <div className="space-y-6">
      {/* Welcome banner: navy band, orange stripe and angled photo from the brochure */}
      <section className="relative isolate overflow-hidden rounded-2xl bg-brand-700 bg-brand-gradient text-white shadow-lift">
        <div
          aria-hidden="true"
          className="absolute inset-y-0 right-0 -z-10 hidden w-1/2 bg-accent-orange [clip-path:polygon(96px_0,100%_0,100%_100%,0_100%)] md:block"
        />
        <img
          src={plantPhoto}
          alt=""
          className="absolute inset-y-0 right-0 -z-10 hidden h-full w-[calc(50%-14px)] object-cover object-[50%_60%] [clip-path:polygon(96px_0,100%_0,100%_100%,0_100%)] md:block"
        />

        <div className="px-6 py-8 md:w-1/2 md:py-10 lg:px-8">
          <p className="text-sm text-white/80">
            {new Date().toLocaleDateString("en-IN", {
              weekday: "long",
              day: "2-digit",
              month: "long",
              year: "numeric",
            })}
          </p>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Welcome back, {user?.name || "User"}
          </h1>
          {data && (
            <p className="mt-2 text-sm text-white/80">
              {totals.pendingAttendance > 0
                ? `${totals.pendingAttendance} ${totals.pendingAttendance === 1 ? "employee still needs" : "employees still need"} attendance marked for today.`
                : totals.employees > 0
                  ? "Attendance is complete for today."
                  : "Approved employees and their attendance will appear here."}
            </p>
          )}

          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="btn mt-5 bg-white text-brand-700 hover:bg-brand-50 focus-visible:ring-white focus-visible:ring-offset-brand-700"
          >
            <Icon name="refresh" size={16} className={loading ? "animate-spin" : ""} />
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </section>

      {error && (
        <Notice>
          <p className="font-medium">Dashboard data could not be loaded.</p>
          <p className="mt-1">{error}</p>
        </Notice>
      )}

      {isHQ && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-ink-700 dark:text-ink-200">Show figures for</span>
          <CompanySelect value={company} onChange={setCompany} />
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total Employees" value={totals.employees} icon="users" description={`${totals.joinedThisMonth} joined and ${totals.leftThisMonth} left this month`} onClick={() => navigate("/employees?status=APPROVED")} />
            <StatCard label="Present Today" value={today.PRESENT} icon="check" description={`${today.HALF_DAY} more on half day`} accent="green" />
            <StatCard label="Absent Today" value={today.ABSENT} icon="x" description={`${today.LEAVE} on leave, ${today.WEEKLY_OFF} on weekly off`} accent="red" />
            <StatCard label="Pending Attendance" value={totals.pendingAttendance} icon="clock" description="Not marked yet today" accent="orange" onClick={() => navigate("/attendance")} />
            <StatCard label="Attendance This Month" value={percent(totals.attendanceRate)} icon="trend" description="Share of working days attended" onClick={() => navigate("/reports")} />
            <StatCard label="Leave Requests Waiting" value={totals.pendingLeaves} icon="calendar" description={isHQ ? "Waiting for your decision" : "Waiting for HQ"} accent="orange" onClick={() => navigate("/leaves")} />
            {isHQ && (
              <>
                <StatCard label={`Salaries, ${fullMonth(lastPayroll.month)}`} value={shortRupees(lastPayroll.final + lastPayroll.draft)} icon="wallet" description={lastPayroll.draft ? `Net pay, ${shortRupees(lastPayroll.draft)} still in draft` : "Net pay, all finalized"} onClick={() => navigate("/payroll")} />
                <StatCard label="Exits in Progress" value={totals.openExits} icon="exit" description="Clearance or settlement not finished" accent="red" onClick={() => navigate("/exits")} />
              </>
            )}
          </div>

          {isHQ && (
            <section>
              <h2 className="font-display text-lg font-semibold text-brand-700 dark:text-white">
                Employee Document Verification
              </h2>
              <p className="mb-4 mt-1 text-sm text-ink-500 dark:text-ink-300">
                Joining applications and document review overview
              </p>
              <Notice>{verification.error}</Notice>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {VERIFICATION_CARDS.map(([key, label, description, icon, accent]) => (
                  <StatCard
                    key={key}
                    {...{ label, description, icon, accent }}
                    value={checks?.[key]}
                    onClick={() => navigate("/document-verification")}
                  />
                ))}
              </div>
            </section>
          )}

          <h2 className="font-display text-lg font-semibold text-brand-700 dark:text-white">Attendance</h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <section className="card p-6">
              <h2 className="card-title">Today</h2>
              <p className="mb-5 mt-1 text-xs text-ink-500 dark:text-ink-300">
                {today.total} marked, {totals.pendingAttendance} not marked yet
              </p>
              <div className="space-y-4">
                {STATUS_ITEMS.map((item) => {
                  const count = today[item.key];
                  const share = today.total ? Math.round((count / today.total) * 100) : 0;
                  return (
                    <div key={item.key}>
                      <div className="mb-1.5 flex items-center justify-between text-sm">
                        <span className="text-ink-600 dark:text-ink-200">{item.label}</span>
                        <span className="font-semibold tabular-nums text-ink-900 dark:text-white">
                          {count}
                          <span className="ml-2 inline-block w-9 text-right text-xs font-normal text-ink-400">{share}%</span>
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-ink-100 dark:bg-ink-800">
                        <div className={`h-full rounded-full ${item.bar}`} style={{ width: `${share}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <ChartCard
              className="lg:col-span-2"
              title="Last 30 days"
              subtitle="Share of working days attended. A half day counts as half."
              columns={["Date", "Attendance", "Present", "Half day", "Absent", "Leave"]}
              rows={trend.map((row) => [formatDay(row.date), percent(row.rate), row.PRESENT, row.HALF_DAY, row.ABSENT, row.LEAVE])}
              empty="Attendance appears here once it is marked."
            >
              <TrendChart data={trend} xKey="date" yKey="rate" name="Attendance" formatX={shortDay} formatTip={formatDay} formatY={(value) => `${value}%`} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} />
            </ChartCard>
          </div>

          <h2 className="font-display text-lg font-semibold text-brand-700 dark:text-white">Workforce</h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard
              title="Employees"
              subtitle="At the end of each month, last 12 months"
              columns={["Month", "Employees"]}
              rows={totals.employees || joinedOrLeft ? data.workforce.map((row) => [fullMonth(row.month), row.headcount]) : []}
              empty="Employees appear here once they are approved."
            >
              <TrendChart data={data.workforce} xKey="month" yKey="headcount" name="Employees" formatX={shortMonth} formatTip={fullMonth} domain={[0, "auto"]} />
            </ChartCard>
            <ChartCard
              title="Joined and left"
              subtitle="Each month, last 12 months"
              columns={["Month", "Joined", "Left"]}
              rows={joinedOrLeft ? data.workforce.map((row) => [fullMonth(row.month), row.joined, row.left]) : []}
              empty="Nobody joined or left in the last 12 months."
            >
              <ColumnChart data={data.workforce} series={[["joined", "Joined"], ["left", "Left"]]} formatX={shortMonth} formatTip={fullMonth} />
            </ChartCard>
          </div>

          <div className={`grid grid-cols-1 gap-4 ${isHQ ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
            {isHQ && (
              <ChartCard title="By company" subtitle="Active employees" columns={["Company", "Employees"]} rows={asRows(data.companies, companyName)} empty="Companies appear here once employees are approved.">
                <RankedBars rows={topRows(data.companies, 8, companyName)} />
              </ChartCard>
            )}
            <ChartCard title="By designation" subtitle="Active employees" columns={["Designation", "Employees"]} rows={asRows(data.designations)} empty="Designations appear here once employees are approved.">
              <RankedBars rows={topRows(data.designations, 8)} />
            </ChartCard>
            {isHQ ? (
              <ChartCard
                title="Sites with the lowest attendance"
                subtitle="This month so far"
                columns={["Site", "Attendance"]}
                rows={data.siteAttendance.map((row) => [`${row.name} (${row.company})`, percent(row.rate)])}
                empty="Attendance appears here once it is marked this month."
              >
                <RankedBars max={100} format={percent} rows={data.siteAttendance.slice(0, 8).map((row) => ({ key: `${row.company}-${row.name}`, name: row.name, value: row.rate }))} />
              </ChartCard>
            ) : (
              <ChartCard title="Joining applications" subtitle="Not approved yet" columns={["Status", "Applications"]} rows={pipeline.map((row) => [row.name, row.value])} empty="">
                <RankedBars rows={pipeline} />
              </ChartCard>
            )}
          </div>

          <h2 className="font-display text-lg font-semibold text-brand-700 dark:text-white">
            {isHQ ? "Payroll and leave" : "Leave"}
          </h2>
          <div className={`grid grid-cols-1 gap-4 ${isHQ ? "lg:grid-cols-2" : ""}`}>
            {isHQ && (
              <ChartCard
                title="Net pay"
                subtitle="Each month, last 6 months"
                columns={["Month", "Finalized or paid", "Draft"]}
                rows={paid.map((row) => [fullMonth(row.month), inr(row.final), inr(row.draft)])}
                empty="Net pay appears here once payslips are generated."
              >
                <ColumnChart data={data.payroll} stacked series={[["final", "Finalized or paid"], ["draft", "Draft"]]} formatX={shortMonth} formatTip={fullMonth} formatY={shortRupees} formatValue={inr} />
              </ChartCard>
            )}
            <ChartCard
              title="Approved leave"
              subtitle="Days each month, last 6 months"
              columns={["Month", "Paid", "Unpaid"]}
              rows={leaveMonths.map((row) => [fullMonth(row.month), row.paid, row.unpaid])}
              empty="Approved leave appears here."
            >
              <ColumnChart data={data.leaveDays} stacked series={[["paid", "Paid"], ["unpaid", "Unpaid"]]} formatX={shortMonth} formatTip={fullMonth} />
            </ChartCard>
          </div>

          <div className={`grid grid-cols-1 gap-4 ${isHQ ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
            <PeopleList
              title="On leave today"
              subtitle={people(data.onLeaveToday.length)}
              items={data.onLeaveToday.map((item) => ({ ...item, icon: "calendar", text: item.employeeId, when: `until ${shortDay(item.until)}` }))}
              empty="Nobody is on approved leave today."
            />
            <PeopleList
              title="Coming up"
              subtitle="Birthdays and work anniversaries in 14 days, IDs expiring in 60 days"
              items={data.upcoming.map((item) => ({ ...item, icon: EVENT_ICONS[item.type], text: `${eventText(item)} · ${item.employeeId}`, when: item.type === "EXPIRY" ? formatDay(item.date) : shortDay(item.date) }))}
              empty="Nothing is coming up."
            />
            {isHQ && (
              <ChartCard title="Joining applications" subtitle="Not approved yet" columns={["Status", "Applications"]} rows={pipeline.map((row) => [row.name, row.value])} empty="">
                <RankedBars rows={pipeline} />
              </ChartCard>
            )}
          </div>
        </>
      )}
    </div>
  );
}
