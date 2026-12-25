import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/axios";
import ChartCard from "../components/charts/ChartCard";
import ColumnChart from "../components/charts/ColumnChart";
import RankedBars from "../components/charts/RankedBars";
import CompanySelect from "../components/ui/CompanySelect";
import Notice from "../components/ui/Notice";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Pill from "../components/ui/Pill";
import ApplicationReview from "../components/verification/ApplicationReview";
import useApi from "../hooks/useApi";
import { companyName } from "../data/companies";
import { daysBetween, errorMessage, fullMonth, plural, shortMonth, todayStr } from "../utils/format";

const PAGE_SIZE = 50;

const FILTERS = [
  ["WAITING", "Waiting for you"],
  ["SUBMITTED", "Submitted"],
  ["UNDER_VERIFICATION", "Under verification"],
  ["CORRECTION_REQUIRED", "Sent back"],
  ["APPROVED", "Approved"],
  ["REJECTED", "Rejected"],
  ["", "All applications"],
];

const PILLS = {
  DRAFT: ["Draft", "gray"],
  CORRECTION_REQUIRED: ["Sent back", "orange"],
  APPROVED: ["Approved", "green"],
  REJECTED: ["Rejected", "red"],
};

// Days since Site HR sent the form, or where it is now
function StatePill({ employee }) {
  if (PILLS[employee.status]) {
    const [text, tone] = PILLS[employee.status];
    return <Pill tone={tone}>{text}</Pill>;
  }
  const sent = new Date(employee.submittedAt || employee.resubmittedAt || employee.createdAt);
  const days = daysBetween(sent.toLocaleDateString("en-CA"), todayStr());
  return (
    <Pill tone={days > 5 ? "red" : days >= 2 ? "orange" : "gray"} title="Time since Site HR sent the form">
      {days <= 0 ? "Today" : plural(days, "day")}
    </Pill>
  );
}

const STAGES = [
  ["SUBMITTED", "Submitted", "submitted", "Waiting to be started", "border-t-brand-500"],
  ["UNDER_VERIFICATION", "Under verification", "reviewing", "Documents being checked", "border-t-brand-500"],
  ["CORRECTION_REQUIRED", "Sent back", "sentBack", "With Site HR to correct", "border-t-accent-orange"],
  ["APPROVED", "Approved", "approvedThisMonth", `In ${fullMonth(todayStr().slice(0, 7)).split(" ")[0]}`, "border-t-accent-green"],
];

export default function DocumentVerification() {
  const [company, setCompany] = useState("");
  const [search, setSearch] = useState("");
  const [searchText, setSearchText] = useState(""); // search, once typing pauses
  const [status, setStatus] = useState("WAITING");
  const [selectedId, setSelectedId] = useState("");

  const [employees, setEmployees] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const latest = useRef(0);
  const review = useRef(null);

  const insights = useApi(`/insights/verification${company ? `?company=${company}` : ""}`);

  // The server searches and filters, so no application is left out however
  // many there are. `append` adds the next page to the list.
  const loadList = useCallback(
    async (nextPage = 1, append = false) => {
      const request = ++latest.current;
      try {
        setError("");
        setLoading(true);
        const { data } = await api.get("/employees", {
          params: {
            page: nextPage,
            limit: PAGE_SIZE,
            search: searchText || undefined,
            status: status || undefined,
            company: company || undefined,
          },
        });
        // Ignore a slow reply for a search the user has already changed
        if (request !== latest.current) return;
        setEmployees((previous) => {
          if (!append) return data.employees;
          const shown = new Set(previous.map((employee) => employee._id));
          return [...previous, ...data.employees.filter((employee) => !shown.has(employee._id))];
        });
        setPage(nextPage);
        setTotal(data.totalEmployees);
        // Opens the oldest one the first time
        setSelectedId((current) => current || data.employees[0]?._id || "");
      } catch (err) {
        if (request === latest.current) setError(errorMessage(err, "Unable to load the applications."));
      } finally {
        if (request === latest.current) setLoading(false);
      }
    },
    [searchText, status, company]
  );

  useEffect(() => {
    const timer = setTimeout(() => setSearchText(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const select = (id) => {
    setSelectedId(id);
    // On a phone the application opens below the list
    if (window.innerWidth < 1280) setTimeout(() => review.current?.scrollIntoView({ behavior: "smooth" }), 50);
  };

  const { data } = insights;
  const waiting = data ? data.waited.some((row) => row.count) : false;
  const months = data?.daysToApprove.filter((row) => row.days !== null) || [];

  return (
    <div className="space-y-5">
      <PageHeader title="Document Verification" subtitle="Check joining documents and approve new employees.">
        <CompanySelect value={company} onChange={setCompany} />
      </PageHeader>
      <Notice>{insights.error}</Notice>

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            {STAGES.map(([key, label, field, note, border]) => (
              <button
                key={key}
                type="button"
                aria-pressed={status === key}
                onClick={() => setStatus(status === key ? "WAITING" : key)}
                className={`card border-t-4 dark:border-t-4 ${border} px-4 py-3.5 text-left transition hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${status === key ? "ring-2 ring-brand-500" : ""}`}
              >
                <span className="block text-[13px] font-medium text-ink-600 dark:text-ink-300">{label}</span>
                <span className="block font-display text-[26px] font-bold leading-tight text-brand-700 dark:text-white">{data[field]}</span>
                <span className="block text-xs text-ink-500 dark:text-ink-300">{note}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <ChartCard title="How long they have waited" subtitle="Applications waiting for you" columns={["Waiting", "Applications"]} rows={waiting ? data.waited.map((row) => [row.name, row.count]) : []} empty="No application is waiting.">
              <ColumnChart data={data.waited} xKey="name" series={[["count", "Applications"]]} labels height={180} highlight={{ test: (row) => row.name === "Over 5 days", name: "Too long", restName: "In time" }} />
            </ChartCard>
            <ChartCard title="Documents rejected most" subtitle="Last 3 months" columns={["Document", "Rejected"]} rows={data.rejectedDocuments.map((row) => [row.name, row.count])} empty="No document was rejected.">
              <RankedBars rows={data.rejectedDocuments.slice(0, 5).map((row) => ({ name: row.name, value: row.count }))} />
            </ChartCard>
            <ChartCard title="Days to approve" subtitle="From sent to approved, average" columns={["Month", "Days"]} rows={months.map((row) => [fullMonth(row.month), row.days])} empty="Nobody was approved in the last 6 months.">
              <ColumnChart data={data.daysToApprove} series={[["days", "Days"]]} labels height={206} formatX={shortMonth} formatTip={fullMonth} />
            </ChartCard>
          </div>
        </>
      )}

      <Notice>{error}</Notice>
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Panel flush title={FILTERS.find(([key]) => key === status)[1]} subtitle={status === "WAITING" ? "Oldest first" : "Newest first"}>
          <div className="space-y-2.5 px-5 pb-4">
            <input type="search" aria-label="Search applications" className="input" placeholder="Search name, company or site" value={search} onChange={(event) => setSearch(event.target.value)} />
            <select aria-label="Status" className="input" value={status} onChange={(event) => setStatus(event.target.value)}>
              {FILTERS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
          <ul className="max-h-[620px] divide-y divide-ink-100 overflow-y-auto border-t border-ink-100 dark:divide-ink-800 dark:border-ink-800">
            {employees.map((employee) => {
              const active = employee._id === selectedId;
              return (
                <li key={employee._id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => select(employee._id)}
                    className={`flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 ${
                      active ? "bg-brand-50 shadow-[inset_4px_0_0_#F57D20] dark:bg-ink-800" : "hover:bg-ink-50 dark:hover:bg-ink-800/60"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink-900 dark:text-white">{employee.personalDetails?.name || "Unnamed employee"}</span>
                      <span className="block truncate text-xs text-ink-500 dark:text-ink-300">
                        {companyName(employee.employmentDetails?.company)} · {employee.employmentDetails?.clientSite || "—"}
                      </span>
                    </span>
                    <StatePill employee={employee} />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-ink-100 px-5 py-3 text-[13px] text-ink-600 dark:border-ink-800 dark:text-ink-300" role="status">
            {loading ? "Loading..." : employees.length ? `Showing ${employees.length} of ${total}` : "No applications found."}
            {!loading && employees.length < total && (
              <button type="button" className="btn-outline btn-small ml-3" onClick={() => loadList(page + 1, true)}>Show more</button>
            )}
          </div>
        </Panel>

        <section ref={review} className="card min-w-0 scroll-mt-20 p-5">
          {selectedId ? (
            <ApplicationReview
              key={selectedId}
              employeeId={selectedId}
              onChange={() => {
                loadList();
                insights.reload();
              }}
            />
          ) : (
            <p className="py-20 text-center text-sm text-ink-500 dark:text-ink-300">
              {loading ? "Loading..." : "Choose an application from the list to check its documents."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
