import { useState } from "react";
import { Link } from "react-router-dom";
import { ATTENDANCE, UNMARKED } from "../data/attendance";
import { companyName } from "../data/companies";
import useApi from "../hooks/useApi";
import { formatDay, percent, plural, shortDay } from "../utils/format";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import Notice from "./ui/Notice";
import Panel from "./ui/Panel";
import Person from "./ui/Person";

const SHOWN = 8; // sites before "Show all"
const LOW = 85; // a site below this over the whole period needs a look

const GOOD = "bg-[#E6F4E4] text-[#1F6B1C] dark:bg-green-950 dark:text-green-300";
const FAIR = "bg-[#FEE3CB] text-[#8A3C00] dark:bg-amber-950 dark:text-amber-300";
const POOR = "bg-[#FAD9D7] text-[#A81F1E] dark:bg-red-950 dark:text-red-300";
const OFF = "bg-[#ECEFF7] text-ink-600 dark:bg-ink-800 dark:text-ink-300";
const NONE = "border border-dashed border-ink-300 text-ink-600 dark:border-ink-600 dark:text-ink-300";
const toneOf = (rate) => (rate >= 90 ? GOOD : rate >= 75 ? FAIR : POOR);
const LEGEND = [
  ["90% or more", GOOD],
  ["75 to 89%", FAIR],
  ["Below 75%", POOR],
  ["Weekly off", OFF],
  ["Not marked", NONE],
];

// Days of all people of a site added up
const MISSED = [["absent", "Absent"], ["halfDay", "Half day"], ["leave", "Leave"], ["unmarked", "Not marked"]];

const weekday = (date, size = "short") => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: size });
const change = (now, before) =>
  now === null || before === null ? "" : now === before ? "No change" : `${Math.abs(now - before)}% ${now > before ? "higher" : "lower"}`;

// What a box says: [big text, small text, colours, the whole sentence]
const describe = (day, isToday) => {
  if (day.working) {
    const missing = day.unmarked ? `, ${day.unmarked} not marked` : "";
    return [`${day.rate}%`, `${day.came}/${day.working}`, toneOf(day.rate), `${day.rate}%, ${day.came} of ${day.working} came${missing}`];
  }
  if (day.unmarked) return ["?", isToday ? "Not yet" : "", NONE, `${day.unmarked} not marked${isToday ? " yet" : ""}`];
  if (day.off) return ["WO", "", OFF, "Weekly off"];
  return ["", "", "", "Nobody to mark"];
};

function Day({ site, date, today, withDate, onOpen }) {
  const day = site.days[date];
  const [big, small, tone, sentence] = describe(day, date === today);
  if (!big) return <span className="block h-11" title={sentence} />;
  return (
    <button
      type="button"
      title={`${site.name}, ${shortDay(date)}: ${sentence}`}
      aria-label={`${site.name}, ${weekday(date, "long")} ${shortDay(date)}: ${sentence}. Show people`}
      onClick={() => onOpen({ site, date })}
      className={`relative flex h-11 w-full flex-col items-center justify-center rounded-md leading-tight transition hover:ring-2 hover:ring-brand-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${withDate ? "!h-14" : ""} ${tone}`}
    >
      {withDate && <span className="text-[11px]">{weekday(date)} {Number(date.slice(8))}</span>}
      <span className="text-[13px] font-semibold">{big}</span>
      {small && <span className="text-[11px]">{small}</span>}
      {day.working > 0 && day.unmarked > 0 && (
        <span aria-hidden="true" className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-accent-orange" />
      )}
    </button>
  );
}

function Rate({ site }) {
  return (
    <>
      <span className="font-display text-lg font-bold text-ink-900 dark:text-white">{percent(site.rate)}</span>
      <span className="block text-xs text-ink-500 dark:text-ink-300">{change(site.rate, site.before)}</span>
    </>
  );
}

const missed = (site) =>
  [
    site.absent && `${site.absent} absent`,
    site.halfDay && plural(site.halfDay, "half day"),
    site.leave && `${site.leave} on leave`,
  ].filter(Boolean);

function Missed({ site }) {
  const list = missed(site);
  return (
    <span className="text-[13px] text-ink-600 dark:text-ink-200">
      {list.join(", ") || (site.rate === null ? "—" : "None")}
      {site.unmarked > 0 && <span className="block font-medium text-amber-800 dark:text-amber-300">{site.unmarked} not marked</span>}
    </span>
  );
}

// Who came and who did not, at one site on one day
function SiteDay({ site, date, today, onClose }) {
  const { data, error, loading } = useApi(
    `/insights/site-day?${new URLSearchParams({ company: site.company, clientSite: site.name, date })}`
  );
  const order = ["ABSENT", "", "HALF_DAY", "LEAVE", "PRESENT", "WEEKLY_OFF"];
  const people = [...(data?.people || [])].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));

  return (
    <Modal
      open
      onClose={onClose}
      title={site.name}
      subtitle={`${weekday(date, "long")}, ${formatDay(date)}. ${describe(site.days[date], date === today)[3]}`}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>Close</button>
          <Link className="btn-primary" to={`/attendance?${new URLSearchParams({ date, company: site.company, search: site.name })}`}>Open attendance</Link>
        </>
      }
    >
      <Notice>{error}</Notice>
      {loading && <p className="py-6 text-center text-sm text-ink-500 dark:text-ink-300">Loading...</p>}
      {data && !people.length && <p className="py-6 text-center text-sm text-ink-500 dark:text-ink-300">Nobody to show for this day.</p>}
      <ul className="divide-y divide-ink-100 dark:divide-ink-800">
        {people.map((person) => {
          const status = ATTENDANCE[person.status];
          const times = [person.checkIn, person.checkOut].filter(Boolean).join(" to ");
          return (
            <li key={person.employeeId || person.employeeName} className="flex items-center justify-between gap-3 py-2.5">
              <Person name={person.employeeName} detail={[person.employeeId, times, person.remarks].filter(Boolean).join(" · ")} />
              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${status?.chip || NONE}`}>
                {status?.label || UNMARKED.label}{person.halfDayType && ` (${person.halfDayType})`}
              </span>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

// Every site over the last 14 days, the weakest first.
export default function SiteAttendance({ data, today }) {
  const [show, setShow] = useState("ALL");
  const [all, setAll] = useState(false);
  const [opened, setOpened] = useState(null); // { site, date }
  const { days, sites, total } = data;

  const low = sites.filter((site) => site.rate !== null && site.rate < LOW);
  const unmarked = sites.filter((site) => site.unmarked > 0);
  const listed = { ALL: sites, LOW: low, UNMARKED: unmarked }[show];
  const visible = all ? listed : listed.slice(0, SHOWN);

  const compared = change(total.rate, total.before);
  const facts = [
    ["All sites", percent(total.rate), compared && `${compared} ${total.rate === total.before ? "from" : "than"} the 14 days before`],
    [`Sites below ${LOW}%`, low.length, `Of ${plural(sites.length, "site")}`],
    ["Days absent", total.absent, `${plural(total.leave, "day")} on leave`],
    ["Days not marked", total.unmarked, total.unmarked ? `At ${plural(unmarked.length, "site")}. Not paid until marked` : "Everything is marked"],
  ];

  return (
    <Panel
      title="Attendance by site, last 14 days"
      subtitle={`${shortDay(days[0])} to ${shortDay(days.at(-1))}. Weakest site first. Tap a day to see the people.`}
      action={
        <FormField label="Show" className="w-[190px]" value={show} onChange={(event) => { setShow(event.target.value); setAll(false); }}>
          <option value="ALL">All sites ({sites.length})</option>
          <option value="LOW">Below {LOW}% ({low.length})</option>
          <option value="UNMARKED">With days not marked ({unmarked.length})</option>
        </FormField>
      }
    >
      <dl className="mb-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg bg-ink-50 px-4 py-3 dark:bg-ink-950/40 lg:grid-cols-4">
        {facts.map(([label, value, note]) => (
          <div key={label}>
            <dt className="text-xs text-ink-600 dark:text-ink-300">{label}</dt>
            <dd>
              <span className="font-display text-xl font-bold text-ink-900 dark:text-white">{value}</span>
              <span className="block text-xs text-ink-500 dark:text-ink-300">{note}</span>
            </dd>
          </div>
        ))}
      </dl>

      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-600 dark:text-ink-200" aria-label="Colours">
        {LEGEND.map(([label, tone]) => (
          <li key={label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`flex h-4 w-4 items-center justify-center rounded text-[11px] font-semibold ${tone}`}>{tone === NONE && "?"}</span>{label}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-accent-orange" />Some people not marked
        </li>
        <li>6/7 means 6 of 7 people came</li>
      </ul>

      {!listed.length ? (
        <p className="rounded-lg bg-brand-50/60 px-6 py-10 text-center text-sm text-ink-500 dark:bg-ink-800/40 dark:text-ink-300">
          {show === "ALL" ? "Attendance appears here once a site has employees." : "No site here. Well done."}
        </p>
      ) : (
        <>
          {/* Wide screens: one row for each site */}
          <div className="relative hidden overflow-x-auto min-[1400px]:block">
            <table className="w-full min-w-[960px] table-fixed border-separate border-spacing-x-1 border-spacing-y-1.5 text-sm">
              <thead>
                <tr className="text-xs text-ink-500 dark:text-ink-300">
                  <th scope="col" className="w-[170px] text-left font-medium">Site</th>
                  <th scope="col" className="w-[78px] text-left font-medium"><span className="block">14 days</span><span className="block">and before</span></th>
                  {days.map((date) => (
                    <th key={date} scope="col" className={`text-center font-medium ${date === today ? "text-brand-700 dark:text-white" : ""}`}>
                      <span className={`block ${date === today ? "text-[11px]" : ""}`}>{date === today ? "Today" : weekday(date)}</span>
                      <span className="block text-[13px] font-semibold">{Number(date.slice(8))}</span>
                    </th>
                  ))}
                  {MISSED.map(([key, label]) => (
                    <th key={key} scope="col" className="w-[42px] text-center align-bottom text-[11px] font-medium">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((site) => (
                  <tr key={`${site.company} ${site.name}`}>
                    <th scope="row" className="pr-2 text-left font-normal">
                      <span className="block truncate font-medium text-ink-900 dark:text-white" title={`${site.name}, ${companyName(site.company)}`}>{site.name}</span>
                      <span className="block text-xs text-ink-500 dark:text-ink-300">{plural(site.people, "person", "people")}</span>
                    </th>
                    <td className="leading-tight"><Rate site={site} /></td>
                    {days.map((date) => (
                      <td key={date} className="p-0"><Day site={site} date={date} today={today} onOpen={setOpened} /></td>
                    ))}
                    {MISSED.map(([key]) => (
                      <td key={key} className={`text-center tabular-nums ${site[key] ? "font-semibold text-ink-900 dark:text-white" : "text-ink-500 dark:text-ink-300"}`}>
                        {site[key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Smaller screens: one block for each site, a week on each line on phones */}
          <ul className="divide-y divide-ink-100 dark:divide-ink-800 min-[1400px]:hidden">
            {visible.map((site) => (
              <li key={`${site.company} ${site.name}`} className="py-4 first:pt-1">
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-ink-900 dark:text-white">{site.name}</p>
                    <p className="text-xs text-ink-500 dark:text-ink-300">{plural(site.people, "person", "people")}</p>
                    <Missed site={site} />
                  </div>
                  <div className="shrink-0 text-right leading-tight"><Rate site={site} /></div>
                </div>
                <div className="grid grid-cols-7 gap-1 lg:grid-cols-[repeat(14,minmax(0,1fr))]">
                  {days.map((date) => <Day key={date} site={site} date={date} today={today} withDate onOpen={setOpened} />)}
                </div>
              </li>
            ))}
          </ul>

          {listed.length > SHOWN && (
            <button type="button" className="btn-ghost mt-3 w-full" onClick={() => setAll(!all)}>
              {all ? "Show fewer sites" : `Show all ${listed.length} sites`}
            </button>
          )}
        </>
      )}

      {opened && <SiteDay {...opened} today={today} onClose={() => setOpened(null)} />}
    </Panel>
  );
}
