import { useState } from "react";
import { Link } from "react-router-dom";
import plantPhoto from "../assets/brochure-plant.webp";
import ChartCard from "../components/charts/ChartCard";
import ColumnChart from "../components/charts/ColumnChart";
import Heatmap from "../components/charts/Heatmap";
import RankedBars from "../components/charts/RankedBars";
import TrendChart from "../components/charts/TrendChart";
import { shortRupees } from "../components/charts/chartTheme";
import StatusStrip from "../components/StatusStrip";
import CompanySelect from "../components/ui/CompanySelect";
import FormField from "../components/ui/FormField";
import Icon from "../components/ui/Icon";
import Notice from "../components/ui/Notice";
import Panel from "../components/ui/Panel";
import Pill from "../components/ui/Pill";
import StatCard from "../components/ui/StatCard";
import { ROLES, useAuth } from "../context/AuthContext";
import { companyName } from "../data/companies";
import useApi from "../hooks/useApi";
import {
  daysBetween,
  formatDay,
  fullMonth,
  inr,
  percent,
  plural,
  shortDay,
  shortMonth,
  todayStr,
} from "../utils/format";

const PERIODS = [["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"]];
const RATE_AXIS = { domain: [0, 100], ticks: [0, 25, 50, 75, 100], formatY: (value) => `${value}%` };

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
};

// "3 more than last month"
const headcountNote = (change) =>
  change ? `${Math.abs(change)} ${change > 0 ? "more" : "fewer"} than last month` : "Same as last month";

// Compares two months in points of a percent.
const rateNote = (months) => {
  const [before, now] = months.slice(-2);
  if (now.rate === null) return { note: "Nothing marked this month" };
  if (before.rate === null) return { note: "This month so far" };
  const change = now.rate - before.rate;
  if (!change) return { note: `Same as ${shortMonth(before.month)}` };
  return {
    note: `${Math.abs(change)}% ${change > 0 ? "above" : "below"} ${shortMonth(before.month)}`,
    tone: change > 0 ? "good" : "bad",
  };
};

const EVENTS = {
  BIRTHDAY: ["cake", () => "Birthday"],
  ANNIVERSARY: ["calendar", (event) => `${plural(event.years, "year")} with the group`],
  EXPIRY: ["alert", (event) => `${event.document} ${event.date < todayStr() ? "expired" : "expires"}`],
  HOLIDAY: ["sun", () => "Holiday"],
};

function ActionChips({ items }) {
  const waiting = items.filter((item) => item.count > 0);
  return (
    <section aria-label="Needs your action" className="card flex flex-wrap items-center gap-x-3.5 gap-y-2.5 px-5 py-3.5">
      <h2 className="font-display text-sm font-semibold text-brand-700 dark:text-white">Needs your action</h2>
      {waiting.map((item) => (
        <Link
          key={item.text}
          to={item.to}
          className="inline-flex min-h-10 items-center gap-2 rounded-[10px] bg-[#FEF4EA] px-3.5 text-sm text-[#7A3500] transition hover:bg-[#FEE3CB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-900"
        >
          <strong>{item.count}</strong> {item.text} <Icon name="right" size={14} />
        </Link>
      ))}
      {!waiting.length && <p className="text-sm text-ink-500 dark:text-ink-300">Nothing is waiting for you.</p>}
    </section>
  );
}

// Lists on the dashboard: an icon, a line of text and when it is.
function LineList({ items, empty }) {
  if (!items.length) return <p className="py-8 text-center text-sm text-ink-500 dark:text-ink-300">{empty}</p>;
  return (
    <ul className="max-h-64 space-y-3 overflow-y-auto">
      {items.map((item) => (
        <li key={item.key} className="flex items-start gap-3 text-sm">
          <Icon name={item.icon} className="mt-0.5 shrink-0 text-brand-600 dark:text-brand-300" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-ink-900 dark:text-ink-100">{item.title}</span>
            <span className="block truncate text-xs text-ink-500 dark:text-ink-300">{item.text}</span>
          </span>
          <span className="shrink-0 text-xs text-ink-600 dark:text-ink-300">{item.when}</span>
        </li>
      ))}
    </ul>
  );
}

function Banner({ name, line }) {
  return (
    <section className="relative isolate overflow-hidden rounded-2xl bg-brand-700 bg-brand-gradient text-white shadow-lift">
      <div aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 hidden w-[38%] bg-accent-orange [clip-path:polygon(64px_0,100%_0,100%_100%,0_100%)] md:block" />
      <img
        src={plantPhoto}
        alt=""
        className="absolute inset-y-0 right-0 -z-10 hidden h-full w-[calc(38%-10px)] object-cover object-[50%_60%] [clip-path:polygon(64px_0,100%_0,100%_100%,0_100%)] md:block"
      />
      <div className="px-6 py-6 md:w-[62%] lg:px-7">
        <h1 className="font-display text-2xl font-bold tracking-tight">{greeting()}, {name}</h1>
        <p className="mt-1.5 text-sm text-white/85">
          {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          {line && `. ${line}`}
        </p>
      </div>
    </section>
  );
}

function TrendCard({ data, title, className }) {
  const trend = data.attendanceTrend.filter((row) => row.rate !== null);
  return (
    <ChartCard
      className={className}
      title={title}
      subtitle="Share of working days attended. A half day counts as half."
      columns={["Date", "Attendance", "Present", "Half day", "Absent", "Leave"]}
      rows={trend.map((row) => [formatDay(row.date), percent(row.rate), row.PRESENT, row.HALF_DAY, row.ABSENT, row.LEAVE])}
      empty="Attendance appears here once it is marked."
    >
      <TrendChart data={trend} xKey="date" series={[["rate", "Attendance"]]} formatX={shortDay} formatTip={formatDay} {...RATE_AXIS} />
    </ChartCard>
  );
}

function ComingUp({ events, subtitle }) {
  return (
    <Panel title="Coming up" subtitle={subtitle}>
      <LineList
        empty="Nothing is coming up."
        items={events.map((event) => ({
          key: `${event.type}-${event.employeeId || event.name}-${event.document || event.date}`,
          icon: EVENTS[event.type][0],
          title: event.name,
          text: EVENTS[event.type][1](event),
          when: event.type === "EXPIRY" ? formatDay(event.date) : shortDay(event.date),
        }))}
      />
    </Panel>
  );
}

const COMING_UP = "Birthdays, anniversaries and holidays in 14 days, IDs expiring in 60 days";

function HQDashboard({ data, periodName }) {
  const { totals, todaySummary: today, workforce, payroll, siteHeat } = data;
  const year = data.today.slice(0, 4);
  const thisMonth = workforce.at(-1);
  const netPay = payroll.map((row) => ({ ...row, net: row.final + row.draft }));
  const [before, last] = netPay.slice(-3, -1);
  const payChange = last.net - before.net;
  const joinedOrLeft = workforce.some((row) => row.joined || row.left);

  return (
    <>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          label="Employees"
          value={totals.employees}
          note={headcountNote(thisMonth.headcount - workforce.at(-2).headcount)}
          spark={workforce.map((row) => row.headcount)}
          to="/employees"
        />
        <StatCard
          label="Attendance this month"
          value={percent(totals.attendanceRate)}
          {...rateNote(data.attendanceMonths)}
          spark={data.attendanceMonths.map((row) => row.rate)}
          to="/reports"
        />
        <StatCard
          label={`Net pay, ${fullMonth(last.month).split(" ")[0]}`}
          value={shortRupees(last.net)}
          note={
            !last.net
              ? "No payslips yet"
              : !before.net
                ? "First month with payslips"
                : payChange
                  ? `${payChange > 0 ? "Up" : "Down"} ${inr(Math.abs(payChange))}`
                  : `Same as ${shortMonth(before.month)}`
          }
          spark={netPay.slice(0, -1).map((row) => row.net)}
          to="/payroll"
        />
        <StatCard
          label={`Left in ${year}`}
          value={workforce.filter((row) => row.month.startsWith(year)).reduce((sum, row) => sum + row.left, 0)}
          note={`${thisMonth.left} in ${fullMonth(thisMonth.month).split(" ")[0]}`}
          spark={workforce.map((row) => row.left)}
          to="/exits"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <TrendCard className="lg:col-span-2" data={data} title={`Attendance, ${periodName.toLowerCase()}`} />
        <Panel title="Today" subtitle={`${today.total} marked, ${totals.pendingAttendance} not marked yet`} className="flex flex-col">
          <StatusStrip counts={today} unmarked={totals.pendingAttendance} />
          <div className="mt-auto pt-4"><Link to="/attendance" className="btn-soft w-full">Mark attendance</Link></div>
        </Panel>
      </div>

      <ChartCard
        title="Attendance by site, last 14 days"
        subtitle="Orange days need a look"
        columns={["Site", ...siteHeat.days.map(shortDay)]}
        rows={siteHeat.sites.map((site) => [site.name, ...siteHeat.days.map((day) => percent(site.rates[day]))])}
        empty="Attendance appears here once it is marked."
      >
        <div className="max-h-[420px] overflow-y-auto">
          <Heatmap
            columns={siteHeat.days.map((day) => ({ key: day, label: Number(day.slice(8)), title: formatDay(day) }))}
            rows={siteHeat.sites.map((site) => ({ key: `${site.company}-${site.name}`, name: site.name, values: site.rates }))}
          />
        </div>
      </ChartCard>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard
          title="Joined and left"
          subtitle="Each month, last 12 months"
          columns={["Month", "Joined", "Left", "Employees"]}
          rows={joinedOrLeft ? workforce.map((row) => [fullMonth(row.month), row.joined, row.left, row.headcount]) : []}
          empty="Nobody joined or left in the last 12 months."
        >
          <ColumnChart data={workforce} series={[["joined", "Joined"], ["left", "Left"]]} height={252} formatX={shortMonth} formatTip={fullMonth} />
        </ChartCard>
        <ChartCard
          title="Net pay"
          subtitle="Each month, drafts included"
          columns={["Month", "Finalized or paid", "Draft"]}
          rows={netPay.filter((row) => row.net).map((row) => [fullMonth(row.month), inr(row.final), inr(row.draft)])}
          empty="Net pay appears here once payslips are made."
        >
          <ColumnChart data={netPay} series={[["net", "Net pay"]]} labels height={276} formatX={shortMonth} formatTip={fullMonth} formatY={shortRupees} />
        </ChartCard>
        <ComingUp events={data.upcoming} subtitle={COMING_UP} />
      </div>
    </>
  );
}

const QUICK_ACTIONS = [
  ["/attendance", "clock", "Mark attendance"],
  ["/employee-application", "user-plus", "Add new employee"],
  ["/leaves?new=1", "calendar", "Request leave"],
  ["/tasks?new=1", "list", "Assign a task"],
];

function SiteDashboard({ data }) {
  const { totals, todaySummary: today, pipeline, tasks } = data;
  const overdueDays = tasks.oldest ? daysBetween(tasks.oldest, data.today) : 0;
  const applications = [
    { key: "DRAFT", name: "Draft", value: pipeline.DRAFT || 0, to: "/employees?status=DRAFT" },
    { key: "WAITING", name: "With HQ", value: (pipeline.SUBMITTED || 0) + (pipeline.UNDER_VERIFICATION || 0), to: "/employees?status=WAITING" },
    { key: "CORRECTION_REQUIRED", name: "Sent back to you", value: pipeline.CORRECTION_REQUIRED || 0, alert: true, to: "/employees?status=CORRECTION_REQUIRED" },
    { key: "APPROVED", name: "Approved this month", value: totals.approvedThisMonth, to: "/employees?status=APPROVED" },
  ];

  return (
    <>
      <nav aria-label="Quick actions" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {QUICK_ACTIONS.map(([to, icon, label], index) => (
          <Link
            key={to}
            to={to}
            className={`flex min-h-[72px] flex-col items-start justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 sm:flex-row sm:items-center sm:justify-start sm:gap-3 ${
              index
                ? "card text-brand-700 hover:shadow-lift dark:text-white"
                : "bg-brand-gradient text-white shadow-card hover:brightness-125"
            }`}
          >
            <Icon name={icon} size={20} /> {label}
          </Link>
        ))}
      </nav>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="My team" value={totals.employees} note={`${totals.joinedThisMonth} joined this month`} icon="users" to="/employees" />
        <StatCard label="Attendance this month" value={percent(totals.attendanceRate)} {...rateNote(data.attendanceMonths)} spark={data.attendanceMonths.map((row) => row.rate)} to="/reports" />
        <StatCard
          label="Forms to correct"
          value={applications[2].value}
          note={applications[2].value ? "Sent back by HQ" : "Nothing sent back"}
          tone={applications[2].value ? "warn" : undefined}
          icon="edit"
          to="/employees?status=CORRECTION_REQUIRED"
        />
        <StatCard
          label="Tasks overdue"
          value={tasks.overdue}
          note={tasks.overdue ? `Oldest by ${plural(overdueDays, "day")}` : "Everything is on time"}
          tone={tasks.overdue ? "bad" : "good"}
          icon="list"
          to="/tasks"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <TrendCard className="lg:col-span-2" data={data} title="My site, last 30 days" />
        <Panel title="Today" subtitle={`${today.total} marked, ${totals.pendingAttendance} not marked yet`}>
          <StatusStrip counts={today} unmarked={totals.pendingAttendance} />
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <ChartCard title="Applications" subtitle="Where your forms are" columns={["Stage", "Applications"]} rows={applications.map((row) => [row.name, row.value])} empty="">
          <RankedBars rows={applications} />
        </ChartCard>
        <Panel title="Leave in the next 2 weeks" subtitle={plural(data.leaveSoon.length, "request")}>
          <LineList
            empty="Nobody has asked for leave."
            items={data.leaveSoon.map((leave) => ({
              key: `${leave.employeeId}-${leave.startDate}`,
              icon: "calendar",
              title: leave.name,
              text: leave.startDate === leave.endDate ? shortDay(leave.startDate) : `${shortDay(leave.startDate)} to ${shortDay(leave.endDate)}`,
              when: leave.status === "APPROVED" ? <Pill tone="green">Approved</Pill> : <Pill tone="orange">Waiting</Pill>,
            }))}
          />
        </Panel>
        <Panel title="Tasks this week" subtitle={`${tasks.week.length} not finished`}>
          <LineList
            empty="No tasks are due this week."
            items={tasks.week.map((task) => ({
              key: task._id,
              icon: "list",
              title: task.title,
              text: task.employeeName,
              when: task.dueDate < data.today ? <Pill tone="red">{shortDay(task.dueDate)}</Pill> : shortDay(task.dueDate),
            }))}
          />
        </Panel>
        <ComingUp events={data.upcoming} subtitle="At your site" />
      </div>
    </>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const isHQ = user?.role !== ROLES.HR;
  const [company, setCompany] = useState("");
  const [days, setDays] = useState("30");
  const { data, error, loading } = useApi(`/dashboard?days=${days}${company ? `&company=${company}` : ""}`);

  const totals = data?.totals;
  const line =
    totals &&
    (totals.employees === 0
      ? "Approved employees and their attendance will appear here."
      : totals.pendingAttendance
        ? `${totals.employees - totals.pendingAttendance} of ${plural(totals.employees, "employee")} are marked today.`
        : "Attendance is complete for today.");

  return (
    <div className="space-y-4 lg:space-y-5">
      <Banner name={user?.name || "User"} line={isHQ || !totals ? line : `${user.assignedSite}. ${line}`} />

      {error && <Notice>Dashboard data could not be loaded. {error}</Notice>}

      {isHQ && (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <p className="text-sm text-ink-600 dark:text-ink-300">
            {company ? companyName(company) : "All companies"}
          </p>
          <div className="flex flex-wrap items-end gap-2.5">
            <CompanySelect value={company} onChange={setCompany} />
            <FormField label="Period" value={days} onChange={(event) => setDays(event.target.value)}>
              {PERIODS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </FormField>
          </div>
        </div>
      )}

      {!data && loading && (
        <div className="flex min-h-[300px] flex-col items-center justify-center">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
          <p className="mt-3 text-sm text-ink-500 dark:text-ink-300">Loading dashboard...</p>
        </div>
      )}

      {data && isHQ && (
        <>
          <ActionChips
            items={[
              { count: (data.pipeline.SUBMITTED || 0) + (data.pipeline.UNDER_VERIFICATION || 0), text: "applications to verify", to: "/document-verification" },
              { count: totals.pendingLeaves, text: "leave requests", to: "/leaves" },
              { count: totals.pendingAttendance, text: "people not marked today", to: "/attendance" },
              { count: totals.draftPayslips, text: "payslips to finalize", to: "/payroll" },
              { count: totals.openExits, text: "exits to finish", to: "/exits" },
            ]}
          />
          <HQDashboard data={data} periodName={PERIODS.find(([value]) => value === days)[1]} />
        </>
      )}
      {data && !isHQ && <SiteDashboard data={data} />}
    </div>
  );
}
