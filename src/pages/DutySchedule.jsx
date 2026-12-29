import { useState } from "react";
import api from "../api/axios";
import AssignDuties from "../components/duty/AssignDuties";
import DutyDialog from "../components/duty/DutyDialog";
import ShiftSettings from "../components/duty/ShiftSettings";
import ActionMenu from "../components/ui/ActionMenu";
import CompanySelect from "../components/ui/CompanySelect";
import FormField from "../components/ui/FormField";
import Icon from "../components/ui/Icon";
import Notice from "../components/ui/Notice";
import PageHeader from "../components/ui/PageHeader";
import Pager from "../components/ui/Pager";
import Panel from "../components/ui/Panel";
import Person from "../components/ui/Person";
import StatCard from "../components/ui/StatCard";
import { WORK_MODES, workMode } from "../data/workOptions";
import { isHQ as checkHQ, useAuth } from "../context/AuthContext";
import useApi from "../hooks/useApi";
import useWhatsApp from "../hooks/useWhatsApp";
import { downloadFile } from "../utils/download";
import { addDays, errorMessage, formatDay, plural, shortDay, todayStr, weekday } from "../utils/format";

const PAGE_SIZE = 25;

// Weeks are shown from Monday to Sunday.
const mondayOf = (date) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

// The later a shift starts, the darker it is. The name is always written too.
const shade = (startTime) => {
  if (startTime < "04:00" || startTime >= "19:00") return "bg-brand-700 text-white dark:bg-brand-500";
  if (startTime >= "12:00") return "bg-brand-200 text-brand-900 dark:bg-brand-800 dark:text-white";
  return "bg-brand-50 text-brand-700 dark:bg-ink-800 dark:text-brand-100";
};

function Cell({ person, date, today, onOpen }) {
  const duty = person.duties[date];
  const leave = person.leave[date];
  const away = date < person.joined || (person.lastDay && date > person.lastDay);
  const closed = date < today || away || leave === "FULL";
  const base = "flex h-[72px] w-full flex-col items-center justify-center overflow-hidden rounded-lg px-1 text-center text-[11px] leading-[15px]";

  let look = "border border-dashed border-ink-200 text-ink-500 dark:border-ink-700 dark:text-ink-300";
  let text = closed ? "–" : <Icon name="plus" size={14} />;
  let words = "nothing planned";
  if (away) {
    look = "text-ink-400";
    words = "not working here";
  } else if (leave === "FULL") {
    look = "border border-brand-300 font-semibold text-brand-700 dark:border-brand-500 dark:text-brand-200";
    text = "Leave";
    words = "on approved leave";
  } else if (duty?.off) {
    look = "bg-ink-100 font-medium text-ink-600 dark:bg-ink-800 dark:text-ink-300";
    text = words = "Weekly off";
  } else if (duty) {
    look = shade(duty.startTime);
    words = `${duty.shiftName}, ${duty.startTime} to ${duty.endTime}, ${workMode(duty.workMode)}${duty.post ? `, ${duty.post}` : ""}`;
    text = (
      <>
        <span className="max-w-full truncate text-xs font-semibold">{duty.shiftName}</span>
        <span className="whitespace-nowrap">{duty.startTime}–{duty.endTime}</span>
        <span className={duty.workMode === "ONSITE" ? "" : "font-semibold"}>{workMode(duty.workMode)}</span>
        {(duty.post || leave) && <span className="max-w-full truncate">{leave ? "Half-day leave" : duty.post}</span>}
      </>
    );
  }

  if (closed) return <span className={`${base} ${look}`} title={words}>{text}</span>;
  return (
    <button
      type="button"
      title={duty?.note ? `${words}. ${duty.note}` : words}
      aria-label={`${person.employeeName}, ${formatDay(date)}: ${words}`}
      onClick={onOpen}
      className={`${base} ${look} transition hover:ring-2 hover:ring-brand-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500`}
    >
      {text}
    </button>
  );
}

// Who is at which shift on one day
function Cover({ people, date }) {
  const shifts = new Map();
  people.forEach((person) => {
    const duty = person.duties[date];
    if (!duty || duty.off || person.leave[date] === "FULL") return;
    const key = `${duty.startTime} ${duty.shiftName} ${duty.endTime}`;
    if (!shifts.has(key)) shifts.set(key, { ...duty, names: [] });
    const about = [duty.workMode !== "ONSITE" && workMode(duty.workMode), duty.post].filter(Boolean).join(", ");
    shifts.get(key).names.push(about ? `${person.employeeName} (${about})` : person.employeeName);
  });
  const rows = [...shifts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, shift]) => ({ key, ...shift }));

  if (!rows.length) return <p className="text-sm text-ink-500 dark:text-ink-300">No duty is planned for this day.</p>;
  return (
    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {rows.map((row) => (
        <li key={row.key} className="min-w-0 rounded-[10px] border border-ink-100 p-3.5 dark:border-ink-800">
          <p className="flex items-center justify-between gap-2">
            <span className={`truncate rounded-md px-2 py-0.5 text-xs font-semibold ${shade(row.startTime)}`}>{row.shiftName}</span>
            <span className="font-display text-lg font-bold text-brand-700 dark:text-white">{row.names.length}</span>
          </p>
          <p className="mt-1 text-xs text-ink-500 dark:text-ink-300">{row.startTime} to {row.endTime}</p>
          <p className="mt-1.5 line-clamp-2 text-[13px] text-ink-700 dark:text-ink-200" title={row.names.join(", ")}>{row.names.join(", ")}</p>
        </li>
      ))}
    </ul>
  );
}

export default function DutySchedule() {
  const { user } = useAuth();
  const isHQ = checkHQ(user);
  const [start, setStart] = useState(() => mondayOf(todayStr()));
  const [company, setCompany] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [day, setDay] = useState(""); // for "who is on duty"
  const { data, error, loading, reload } = useApi(`/duties?start=${start}${company ? `&company=${company}` : ""}`);
  const { data: shiftData, error: shiftError, reload: reloadShifts } = useApi("/duties/shifts");
  const shifts = shiftData?.shifts || [];
  const whatsapp = useWhatsApp();

  const [open, setOpen] = useState(null); // { kind: "cell" | "assign" | "shifts", ... }
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const today = data?.today || todayStr();
  const dates = data?.dates || [];
  const people = data?.people || [];
  const end = addDays(start, 6);
  const chosenDay = dates.includes(day) ? day : dates.includes(today) ? today : start;
  const term = search.trim().toLowerCase();
  const shown = people.filter((person) =>
    [person.employeeName, person.employeeId, person.clientSite, person.designation].some((text) => String(text || "").toLowerCase().includes(term))
  );
  const posts = [...new Set(people.flatMap((person) => Object.values(person.duties).map((duty) => duty.post)).filter(Boolean))].sort();
  const holidayOn = (date) => (data?.holidays || []).filter((item) => item.date === date).map((item) => item.name).join(", ");

  const works = (person, date) => date >= person.joined && !(person.lastDay && date > person.lastDay);
  const count = (test) => (data ? people.filter((person) => works(person, chosenDay) && test(person)).length : undefined);
  const away = (person) => person.leave[chosenDay] === "FULL";
  const onDuty = count((person) => !away(person) && person.duties[chosenDay] && !person.duties[chosenDay].off);
  const modes = Object.entries(WORK_MODES)
    .map(([key, label]) => [label, count((person) => !away(person) && person.duties[chosenDay]?.shift && person.duties[chosenDay].workMode === key)])
    .filter(([, number]) => number)
    .map(([label, number]) => `${number} ${label.toLowerCase()}`);
  const openDates = dates.filter((date) => date >= today);
  const gaps = openDates.reduce(
    (total, date) => total + people.filter((person) => works(person, date) && !person.duties[date] && person.leave[date] !== "FULL").length,
    0
  );

  const run = async (request) => {
    try {
      setBusy(true);
      setMessage(null);
      const response = await request();
      if (response) {
        setMessage({ type: "success", text: response.data.message });
        await reload();
      }
    } catch (err) {
      setMessage({ type: "error", text: errorMessage(err, err.response ? "Could not save. Please try again." : err.message) });
    } finally {
      setBusy(false);
    }
  };

  const done = async (text) => {
    setOpen(null);
    setMessage({ type: "success", text });
    await reload();
  };
  const show = (what) => {
    setMessage(null);
    setOpen(what);
  };
  const move = (date) => {
    setMessage(null);
    setStart(mondayOf(date));
  };
  const filter = (set) => (value) => {
    set(value);
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Duty Schedule" subtitle={isHQ ? "Who works when and where, one week at a time." : `${user.assignedSite}. Tap a day to plan a duty.`}>
        {isHQ && <CompanySelect value={company} onChange={filter(setCompany)} />}
        <div className="flex items-end gap-1.5">
          <button type="button" className="btn-outline !px-2.5" aria-label="Previous week" onClick={() => move(addDays(start, -7))}><Icon name="left" size={16} /></button>
          <FormField label="Week of" type="date" value={start} onChange={(event) => event.target.value && move(event.target.value)} />
          <button type="button" className="btn-outline !px-2.5" aria-label="Next week" onClick={() => move(addDays(start, 7))}><Icon name="right" size={16} /></button>
        </div>
        <button type="button" className="btn-primary" onClick={() => show({ kind: "assign" })}>
          <Icon name="plus" size={16} /> Assign duties
        </button>
      </PageHeader>

      <Notice>{error || shiftError}</Notice>
      <Notice type={message?.type}>{message?.text}</Notice>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="On duty" value={onDuty} note={chosenDay === today ? "Today" : `${weekday(chosenDay)}, ${shortDay(chosenDay)}`} icon="users" />
        <StatCard label="Weekly off" value={count((person) => !away(person) && person.duties[chosenDay]?.off)} note="The same day" icon="moon" />
        <StatCard label="On leave" value={count(away)} note="Approved leave" icon="calendar" />
        <StatCard label="Not planned" value={data && gaps} note={!openDates.length ? "This week is over" : gaps ? "Days still open this week" : "This week is complete"} tone={gaps ? "warn" : "good"} icon="alert" />
      </div>

      <Panel
        flush
        title={`${shortDay(start)} to ${formatDay(end)}`}
        subtitle={data && plural(shown.length, "person", "people")}
        action={
          <div className="flex w-full flex-wrap items-end gap-2.5 sm:w-auto">
            <FormField label="Search" type="search" className="w-full min-w-0 sm:w-48" placeholder="Name, ID or site" value={search} onChange={(event) => filter(setSearch)(event.target.value)} />
            <button type="button" className="btn-outline" disabled={busy || end < today} onClick={() => run(() => api.post("/duties/copy-week", { start, company }))}>
              <Icon name="copy" size={16} /> Copy last week
            </button>
            <button type="button" className="btn-outline" disabled={busy} onClick={() => run(() => downloadFile(`/duties/pdf?start=${start}${company ? `&company=${company}` : ""}`, `Duty schedule ${start}.pdf`))}>
              <Icon name="download" size={16} /> PDF
            </button>
            {isHQ && <button type="button" className="btn-ghost" onClick={() => show({ kind: "shifts" })}>Shift times</button>}
          </div>
        }
      >
        <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Duties of the week">
          <table className="w-full min-w-[820px] table-fixed text-sm">
            <colgroup>
              <col className="w-[118px] sm:w-[230px]" />
              {dates.map((date) => <col key={date} />)}
              <col className="w-[60px]" />
            </colgroup>
            <thead>
              <tr className="table-head">
                <th className="sticky left-0 z-10 bg-ink-50 px-4 py-3 dark:bg-ink-900">Employee</th>
                {dates.map((date) => (
                  <th key={date} className="px-1 py-2 text-center" aria-current={date === today ? "date" : undefined}>
                    <span className={date === today ? "text-brand-700 dark:text-white" : ""}>
                      {weekday(date)}
                      <br />
                      {shortDay(date)}
                    </span>
                    {holidayOn(date) && <span className="block truncate font-normal text-[#9A4300] dark:text-amber-300" title={holidayOn(date)}>{holidayOn(date)}</span>}
                    {date === today && <span className="mx-auto mt-1 block h-1 w-8 rounded-full bg-accent-orange" />}
                  </th>
                ))}
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((person) => (
                <tr key={person.employee} className="border-b border-ink-100 last:border-0 dark:border-ink-800">
                  <td className="sticky left-0 z-10 bg-white px-4 py-2 dark:bg-ink-900">
                    <span className="hidden sm:block"><Person name={person.employeeName} detail={isHQ ? person.clientSite : person.designation} /></span>
                    <span className="block text-[13px] font-semibold leading-tight text-ink-900 dark:text-white sm:hidden">{person.employeeName}</span>
                  </td>
                  {dates.map((date) => (
                    <td key={date} className="px-0.5 py-1.5">
                      <Cell person={person} date={date} today={today} onOpen={() => show({ kind: "cell", person, date })} />
                    </td>
                  ))}
                  <td className="pr-3 text-right">
                    <ActionMenu
                      label={`More for ${person.employeeName}`}
                      items={[
                        { label: "Assign many days", icon: "plus", onClick: () => show({ kind: "assign", chosen: [person.employee] }) },
                        {
                          label: "Send week on WhatsApp",
                          icon: "chat",
                          disabled: !Object.keys(person.duties).length,
                          onClick: () => whatsapp.send({ type: "DUTY", employee: person.employee, start }),
                        },
                      ]}
                    />
                  </td>
                </tr>
              ))}
              {!shown.length && !error && (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-ink-500 dark:text-ink-300">
                    {loading ? "Loading..." : people.length ? "Nobody matches." : "No approved employees yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager page={page} limit={PAGE_SIZE} total={shown.length} onChange={setPage} />
      </Panel>

      {data && (
        <Panel
          title={`Who is on duty, ${weekday(chosenDay)} ${shortDay(chosenDay)}`}
          subtitle={[plural(onDuty, "person", "people"), ...modes].join(" · ")}
          action={
            <FormField label="Day" className="w-[150px]" value={chosenDay} onChange={(event) => setDay(event.target.value)}>
              {dates.map((date) => <option key={date} value={date}>{date === today ? "Today" : `${weekday(date)}, ${shortDay(date)}`}</option>)}
            </FormField>
          }
        >
          <Cover people={people} date={chosenDay} />
        </Panel>
      )}

      {open?.kind === "cell" && <DutyDialog {...open} shifts={shifts} posts={posts} onClose={() => setOpen(null)} onDone={done} />}
      {open?.kind === "assign" && (
        <AssignDuties people={people} chosen={open.chosen} shifts={shifts} posts={posts} from={start > today ? start : today} to={end < today ? addDays(today, 6) : end} onClose={() => setOpen(null)} onDone={done} />
      )}
      {open?.kind === "shifts" && (
        <ShiftSettings
          shifts={shifts}
          onChanged={() => Promise.all([reloadShifts(), reload()])}
          onClose={() => setOpen(null)}
        />
      )}
      {whatsapp.dialog}
    </div>
  );
}
