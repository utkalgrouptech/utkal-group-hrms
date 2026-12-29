import { useState } from "react";
import api from "../../api/axios";
import useApi from "../../hooks/useApi";
import { errorMessage, plural } from "../../utils/format";
import ActionMenu from "../ui/ActionMenu";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Notice from "../ui/Notice";
import Pager from "../ui/Pager";
import Panel from "../ui/Panel";
import Person from "../ui/Person";
import Pill from "../ui/Pill";
import { personLabel, teamBelow } from "./hierarchy";

const PAGE_SIZE = 20;

function ManagerDialog({ person, people, isHQ, onClose, onDone }) {
  const current = person.manager?._id || "";
  const [manager, setManager] = useState(current);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Nobody reports to someone in their own team
  const below = teamBelow(people, person._id);
  const choices = people.filter((item) => item._id !== person._id && !below.includes(item));

  const submit = async (event) => {
    event.preventDefault();
    if (manager === current) return onClose();
    try {
      setSaving(true);
      setError("");
      const { data } = await api.patch(`/team/${person._id}`, { manager });
      await onDone(data.message);
    } catch (err) {
      setError(errorMessage(err, "Could not save. Please try again."));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Reports to"
      subtitle={person.name}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button type="submit" form="manager-form" className="btn-primary" disabled={saving}>{saving ? "Saving..." : "Save"}</button>
        </>
      }
    >
      <form id="manager-form" onSubmit={submit} className="space-y-4">
        <FormField label={`Who does ${person.name} report to?`} value={manager} onChange={(event) => setManager(event.target.value)}>
          <option value="">Nobody</option>
          {/* Set by HQ: someone of another site, whom Site HR cannot see */}
          {current && !choices.some((item) => item._id === current) && <option value={current}>{person.manager.name}, {person.manager.clientSite}</option>}
          {choices.map((item) => <option key={item._id} value={item._id}>{personLabel(item, isHQ)}</option>)}
        </FormField>
        <Notice>{error}</Notice>
      </form>
    </Modal>
  );
}

// The team hierarchy: who reports to whom, and how much open work each has.
export default function Team({ isHQ, openTasks, onAssign }) {
  const { data, error, loading, reload } = useApi("/team");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [changing, setChanging] = useState(null);
  const [message, setMessage] = useState("");

  const people = data?.people || [];
  const known = new Set(people.map((person) => person._id));
  const teamOf = new Map();
  people.forEach((person) => {
    const manager = person.manager?._id;
    if (known.has(manager)) teamOf.set(manager, [...(teamOf.get(manager) || []), person]);
  });
  // The top of each team: people with a team who report to nobody shown here
  const tops = people.filter((person) => teamOf.has(person._id) && !known.has(person.manager?._id));
  const alone = people.filter((person) => !teamOf.has(person._id) && !known.has(person.manager?._id));

  const term = search.trim().toLowerCase();
  const matches = (person) =>
    [person.name, person.employeeId, person.designation, person.clientSite].some((text) => String(text || "").toLowerCase().includes(term));
  const shownTops = tops.filter((person) => [person, ...teamBelow(people, person._id)].some(matches));
  const shownAlone = alone.filter(matches);

  const row = (person) => (
    <div className="flex items-center justify-between gap-3 py-2">
      <Person
        name={person.name}
        detail={[person.designation, isHQ && person.clientSite].filter(Boolean).join(" · ") || person.employeeId}
        more={person.manager && !known.has(person.manager._id) ? `Reports to ${person.manager.name}, ${person.manager.clientSite}` : ""}
      />
      <span className="flex shrink-0 items-center gap-1">
        {openTasks[person._id] > 0 && <Pill tone="orange">{plural(openTasks[person._id], "open task")}</Pill>}
        <ActionMenu
          label={`More for ${person.name}`}
          items={[
            { label: "Change manager", icon: "users", onClick: () => { setMessage(""); setChanging(person); } },
            { label: "Assign task", icon: "plus", onClick: () => onAssign(person) },
          ]}
        />
      </span>
    </div>
  );
  const branch = (person) => (
    <li key={person._id}>
      {row(person)}
      {teamOf.has(person._id) && (
        <ul className="ml-[18px] border-l-2 border-brand-100 pl-4 dark:border-ink-700 sm:pl-6">{teamOf.get(person._id).map(branch)}</ul>
      )}
    </li>
  );

  return (
    <div className="space-y-4">
      <Notice>{error}</Notice>
      <Notice type="success">{message}</Notice>
      <input
        type="search"
        aria-label="Search people"
        className="input !w-72 max-w-full"
        placeholder={isHQ ? "Name, ID, designation or site" : "Name, ID or designation"}
        value={search}
        onChange={(event) => { setSearch(event.target.value); setPage(1); }}
      />
      <Panel title="Team hierarchy" subtitle="Who reports to whom. A task can be delegated down the team.">
        {shownTops.length ? (
          <ul className="space-y-3">{shownTops.map(branch)}</ul>
        ) : (
          <p className="py-6 text-center text-sm text-ink-500 dark:text-ink-300">
            {loading && !data ? "Loading..." : term && tops.length ? "No team matches." : "No teams yet. Choose “Reports to” for a person below."}
          </p>
        )}
      </Panel>
      {alone.length > 0 && (
        <Panel flush title="Not in a team yet" subtitle={plural(shownAlone.length, "person", "people")}>
          <ul className="divide-y divide-ink-100 dark:divide-ink-800">
            {shownAlone.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((person) => (
              <li key={person._id} className="flex items-center gap-2 px-5">
                <div className="min-w-0 flex-1">{row(person)}</div>
                <button type="button" className="btn-soft btn-small" aria-label={`Choose who ${person.name} reports to`} onClick={() => { setMessage(""); setChanging(person); }}>
                  Reports to
                </button>
              </li>
            ))}
          </ul>
          <Pager page={page} limit={PAGE_SIZE} total={shownAlone.length} onChange={setPage} />
        </Panel>
      )}
      {changing && (
        <ManagerDialog
          person={changing}
          people={people}
          isHQ={isHQ}
          onClose={() => setChanging(null)}
          onDone={async (text) => {
            setChanging(null);
            setMessage(text);
            await reload();
          }}
        />
      )}
    </div>
  );
}
