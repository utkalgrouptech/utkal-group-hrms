import { useMemo, useState } from "react";
import ChartCard from "../components/charts/ChartCard";
import ColumnChart from "../components/charts/ColumnChart";
import RankedBars from "../components/charts/RankedBars";
import TrendChart from "../components/charts/TrendChart";
import CompanySelect from "../components/ui/CompanySelect";
import FormField from "../components/ui/FormField";
import Icon from "../components/ui/Icon";
import Notice from "../components/ui/Notice";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Person from "../components/ui/Person";
import StatCard from "../components/ui/StatCard";
import Tabs from "../components/ui/Tabs";
import { useAuth, ROLES } from "../context/AuthContext";
import { ATTENDANCE, BY_LETTER, HALF_DAY_TYPES } from "../data/attendance";
import { companyName } from "../data/companies";
import useApi from "../hooks/useApi";
import { saveCsv } from "../utils/download";
import { currentMonth, formatDay, fullMonth, percent, plural, shortMonth } from "../utils/format";

const STATUSES = Object.entries(ATTENDANCE);
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const weekday = (date) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

// Share of working days attended over several rows
const rateOf = (rows) => {
  const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
  const working = sum("PRESENT") + sum("HALF_DAY") + sum("ABSENT") + sum("LEAVE");
  return working ? Math.round(((sum("PRESENT") + sum("HALF_DAY") / 2) / working) * 100) : null;
};

// "6 more than November"
const compare = (now, before, name, unit = "", words = ["more", "less"]) => {
  if (now === null || before === null) return "";
  if (now === before) return `Same as ${name}`;
  return `${Math.abs(now - before)}${unit} ${words[now > before ? 0 : 1]} than ${name}`;
};

function Register({ rows, month, lastDay }) {
  const days = Array.from({ length: lastDay }, (_, index) => index + 1);
  return (
    <div className="max-h-[560px] overflow-auto px-5 pb-5">
      <table className="w-full min-w-[980px] table-fixed border-separate border-spacing-[3px] text-[11px]">
        <thead>
          <tr className="text-ink-500 dark:text-ink-300">
            <th scope="col" className="sticky left-0 top-0 z-20 w-40 bg-white text-left font-medium dark:bg-ink-900">Employee</th>
            {days.map((day) => (
              <th key={day} scope="col" className="sticky top-0 z-10 bg-white pb-1 text-center font-medium dark:bg-ink-900">{day}</th>
            ))}
            <th scope="col" className="sticky top-0 z-10 w-14 bg-white text-right font-medium dark:bg-ink-900">Rate</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.employee}>
              <th
                scope="row"
                className="sticky left-0 z-10 truncate bg-white pr-2 text-left text-[13px] font-medium text-ink-900 dark:bg-ink-900 dark:text-ink-100"
                title={`${row.employeeName}, ${row.employeeId}, ${row.clientSite}`}
              >
                {row.employeeName}
              </th>
              {days.map((day) => {
                const letter = row.days[day - 1];
                const label = letter === "?" ? "Not marked" : `${BY_LETTER[letter.split("-")[0]]?.label}${letter.includes("-") ? `, ${HALF_DAY_TYPES[letter.split("-")[1]].toLowerCase()} (${letter.split("-")[1]})` : ""}`;
                return (
                  <td key={day} className="p-0">
                    {letter && (
                      <span
                        title={`${row.employeeName}, ${formatDay(`${month}-${String(day).padStart(2, "0")}`)}: ${label}`}
                        className={`flex h-7 items-center justify-center rounded font-semibold ${
                          letter === "?"
                            ? "border border-dashed border-ink-300 text-ink-500 dark:border-ink-600 dark:text-ink-300"
                            : BY_LETTER[letter.split("-")[0]].chip
                        }`}
                      >
                        {letter.includes("-") ? <span className="text-center text-[9px] leading-[10px]">H<br />{letter.split("-")[1]}</span> : letter}
                      </span>
                    )}
                  </td>
                );
              })}
              <td className="text-right text-[13px] font-semibold text-ink-900 dark:text-white">{percent(row.rate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Totals({ rows }) {
  return (
    <div className="max-h-[560px] overflow-auto">
      <table className="w-full min-w-[900px] text-sm">
        <thead>
          <tr className="table-head">
            <th className="px-5 py-3">Employee</th>
            {STATUSES.map(([key, { label }]) => <th key={key} className="px-3 py-3 text-right">{label}</th>)}
            <th className="px-3 py-3 text-right">Not marked</th>
            <th className="px-5 py-3 text-right">Attendance</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.employee} className="table-row">
              <td className="px-5 py-2.5">
                <Person name={row.employeeName} detail={`${row.employeeId} · ${companyName(row.company)} · ${row.clientSite}`} />
              </td>
              {STATUSES.map(([key]) => <td key={key} className="px-3 py-2.5 text-right tabular-nums">{row[key]}</td>)}
              <td className={`px-3 py-2.5 text-right tabular-nums ${row.unmarked ? "font-semibold text-[#9A4300] dark:text-amber-300" : ""}`}>{row.unmarked}</td>
              <td className="px-5 py-2.5 text-right font-semibold tabular-nums text-ink-900 dark:text-white">{percent(row.rate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Reports() {
  const { user } = useAuth();
  const isHQ = user.role !== ROLES.HR;
  const [month, setMonth] = useState(currentMonth());
  const [company, setCompany] = useState("");
  const [search, setSearch] = useState("");
  const [view, setView] = useState("register");

  const { data, error, loading } = useApi(
    month ? `/insights/reports?month=${month}${company ? `&company=${company}` : ""}` : null
  );

  const rows = data?.rows || [];
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) =>
      [row.employeeName, row.employeeId, row.clientSite, companyName(row.company)].some((text) =>
        String(text || "").toLowerCase().includes(term)
      )
    );
  }, [rows, search]);

  const figures = useMemo(() => {
    if (!data) return null;
    const [before, now] = data.months.slice(-2);
    const daily = Array.from({ length: 31 }, (_, index) => {
      const day = String(index + 1).padStart(2, "0");
      const find = (list) => list.find((row) => row.date.endsWith(`-${day}`));
      return { day: index + 1, now: find(data.daily)?.rate ?? null, before: find(data.previousDaily)?.rate ?? null };
    }).filter((row) => row.now !== null || row.before !== null);

    const worked = data.daily.filter((row) => row.rate !== null);
    const weekdays = WEEKDAYS.map((name, index) => {
      const same = worked.filter((row) => weekday(row.date) === index);
      return {
        name,
        days: same.length,
        absent: same.length ? +(same.reduce((sum, row) => sum + row.ABSENT, 0) / same.length).toFixed(1) : 0,
      };
    }).filter((row) => row.days);
    const usual = weekdays.reduce((sum, row) => sum + row.absent, 0) / (weekdays.length || 1);

    const sites = new Map();
    data.rows.forEach((row) => {
      const key = `${row.company}|${row.clientSite}`;
      sites.set(key, [...(sites.get(key) || []), row]);
    });

    const people = data.rows
      .map((row) => ({ ...row, missed: row.ABSENT + row.HALF_DAY / 2 }))
      .filter((row) => row.missed > 0)
      .sort((a, b) => b.missed - a.missed);

    return {
      now,
      before,
      daily,
      weekdays,
      usual,
      people,
      unmarked: data.rows.reduce((sum, row) => sum + row.unmarked, 0),
      sites: [...sites]
        .map(([key, list]) => ({ key, name: list[0].clientSite, value: rateOf(list) }))
        .filter((site) => site.value !== null)
        .sort((a, b) => a.value - b.value),
    };
  }, [data]);

  const thisName = data && fullMonth(data.month).split(" ")[0];
  const lastName = data && fullMonth(data.previousMonth).split(" ")[0];

  const download = () => {
    const days = Array.from({ length: data.lastDay }, (_, index) => index + 1);
    saveCsv(
      [
        ["Employee ID", "Name", "Company", "Client site", ...STATUSES.map(([, { label }]) => label), "Not marked", "Attendance %", ...days],
        ...visible.map((row) => [
          row.employeeId, row.employeeName, companyName(row.company), row.clientSite,
          ...STATUSES.map(([key]) => row[key]), row.unmarked, row.rate ?? "", ...days.map((day) => row.days[day - 1]),
        ]),
      ],
      `Attendance-${month}.csv`
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Attendance Reports" subtitle="See patterns for the month, then the day-by-day register.">
        <FormField label="Month" type="month" max={currentMonth()} value={month} onChange={(e) => setMonth(e.target.value)} />
        {isHQ && <CompanySelect value={company} onChange={setCompany} />}
        <button className="btn-outline" disabled={!visible.length} onClick={download}>
          <Icon name="download" size={16} /> Download
        </button>
      </PageHeader>
      <Notice>{error}</Notice>
      {!data && loading && <p className="py-16 text-center text-sm text-ink-500">Loading...</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard
              label="Attendance"
              value={percent(figures.now.rate)}
              note={compare(figures.now.rate, figures.before.rate, lastName, "%", ["higher", "lower"]) || "Of working days marked"}
              tone={figures.now.rate !== null && figures.before.rate !== null && figures.now.rate !== figures.before.rate ? (figures.now.rate > figures.before.rate ? "good" : "bad") : undefined}
              spark={data.months.map((row) => row.rate)}
            />
            <StatCard label="Absent days" value={figures.now.ABSENT} note={compare(figures.now.ABSENT, figures.before.ABSENT, lastName)} tone={figures.now.ABSENT > figures.before.ABSENT ? "bad" : undefined} spark={data.months.map((row) => row.ABSENT)} />
            <StatCard label="Leave days" value={figures.now.LEAVE} note={`${data.unpaidLeave} without pay`} spark={data.months.map((row) => row.LEAVE)} />
            <StatCard
              label="Days not marked"
              value={figures.unmarked}
              note={figures.unmarked ? "These days are not paid" : "Every day is marked"}
              tone={figures.unmarked ? "warn" : "good"}
              icon="alert"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <ChartCard
              className="lg:col-span-2"
              title="Daily attendance"
              subtitle={`${thisName} and ${lastName}, by day of the month`}
              columns={["Day", thisName, lastName]}
              rows={figures.daily.map((row) => [row.day, percent(row.now), percent(row.before)])}
              empty="Attendance appears here once it is marked."
            >
              <TrendChart
                data={figures.daily}
                xKey="day"
                series={[["now", thisName], ["before", lastName]]}
                formatTip={(day) => `Day ${day}`}
                formatY={(value) => `${value}%`}
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
              />
            </ChartCard>
            <ChartCard
              title="Absent by weekday"
              subtitle="Average people absent on that day"
              columns={["Weekday", "People absent"]}
              rows={figures.weekdays.map((row) => [row.name, row.absent])}
              empty="Attendance appears here once it is marked."
            >
              <ColumnChart
                data={figures.weekdays}
                xKey="name"
                series={[["absent", "People absent"]]}
                labels
                highlight={{ test: (row) => row.absent > figures.usual * 1.3, name: "Higher than usual", restName: "Usual" }}
              />
            </ChartCard>
          </div>

          <Panel
            flush
            title="Register"
            subtitle="Every person, every day. A question mark means not marked."
            action={
              <div className="flex flex-wrap items-center gap-2.5">
                <input type="search" aria-label="Search" className="input !w-56" placeholder="Search name, ID or site" value={search} onChange={(e) => setSearch(e.target.value)} />
                <Tabs tabs={[["register", "Register"], ["totals", "Totals"]]} value={view} onChange={setView} />
              </div>
            }
          >
            {!visible.length ? (
              <p className="px-5 pb-10 pt-4 text-center text-sm text-ink-500 dark:text-ink-300">No approved employees match.</p>
            ) : view === "register" ? (
              <>
                <ul className="flex flex-wrap gap-x-4 gap-y-1.5 px-5 pb-3 text-xs text-ink-600 dark:text-ink-300">
                  {STATUSES.map(([key, { letter, label, chip }]) => (
                    <li key={key} className="flex items-center gap-1.5">
                      <span className={`flex h-5 min-w-5 px-0.5 items-center justify-center rounded text-[11px] font-semibold ${chip}`}>{letter}</span> {label}
                    </li>
                  ))}
                </ul>
                <Register rows={visible} month={data.month} lastDay={data.lastDay} />
              </>
            ) : (
              <Totals rows={visible} />
            )}
          </Panel>

          <div className={`grid grid-cols-1 gap-4 ${isHQ ? "lg:grid-cols-2" : ""}`}>
            <ChartCard title="Most absent" subtitle="Days this month. A half day counts as half." columns={["Employee", "Site", "Days"]} rows={figures.people.map((row) => [row.employeeName, row.clientSite, row.missed])} empty="Nobody was absent this month.">
              <RankedBars format={(value) => plural(value, "day")} rows={figures.people.slice(0, 6).map((row) => ({ key: row.employee, name: row.employeeName, value: row.missed }))} />
            </ChartCard>
            {isHQ && (
              <ChartCard title="Lowest sites" subtitle={`Attendance in ${shortMonth(data.month)}`} columns={["Site", "Attendance"]} rows={figures.sites.map((site) => [site.name, percent(site.value)])} empty="Attendance appears here once it is marked.">
                <RankedBars max={100} format={percent} rows={figures.sites.slice(0, 6)} />
              </ChartCard>
            )}
          </div>
        </>
      )}
    </div>
  );
}
