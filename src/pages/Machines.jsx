import { useState } from "react";
import api from "../api/axios";
import { AddMachine, ImportPunches, PersonOfNumber, SetupSteps } from "../components/MachineDialogs";
import ActionMenu from "../components/ui/ActionMenu";
import CompanySelect from "../components/ui/CompanySelect";
import Icon from "../components/ui/Icon";
import Modal from "../components/ui/Modal";
import Notice from "../components/ui/Notice";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Person from "../components/ui/Person";
import Pill from "../components/ui/Pill";
import StatCard from "../components/ui/StatCard";
import { isHQ as checkHQ, useAuth } from "../context/AuthContext";
import { companyName } from "../data/companies";
import useApi from "../hooks/useApi";
import { errorMessage, plural } from "../utils/format";

const WAYS = { FACE: "Face", FINGER: "Fingerprint", CARD: "Card", PASSWORD: "PIN" };
// Punches come as "2026-12-05 09:02:11" in Indian time, everything else in UTC
const toDate = (time) => new Date(time.endsWith("Z") ? time : `${time.replace(" ", "T")}+05:30`);
const inIndia = (time, parts) => toDate(time).toLocaleString("en-IN", { hour12: false, timeZone: "Asia/Kolkata", ...parts });
const clock = { hour: "2-digit", minute: "2-digit" };
const date = { day: "numeric", month: "short" };
const moment = (time) => inIndia(time, { ...date, ...clock });

// Machines call every half minute, so 10 minutes of silence means trouble.
const stateOf = ({ lastSeenAt }) =>
  !lastSeenAt ? ["Never connected", "gray"] : Date.now() - new Date(lastSeenAt) < 10 * 60000 ? ["Online", "green"] : ["Offline", "orange"];

export default function Machines() {
  const { user } = useAuth();
  const isHQ = checkHQ(user);
  const [company, setCompany] = useState("");
  const { data, error, loading, reload } = useApi(`/machines${company ? `?company=${company}` : ""}`);
  const machines = data?.machines || [];
  const nameOf = (id) => machines.find((machine) => machine._id === id)?.name || "";

  const [open, setOpen] = useState(null); // { kind: "add" | "setup" | "number" | "import" | "remove", ... }
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [success, setSuccess] = useState("");
  const online = machines.filter((machine) => stateOf(machine)[0] === "Online").length;

  const show = (what) => {
    setSuccess("");
    setProblem("");
    setOpen(what);
  };
  const finish = async (text) => {
    setOpen(null);
    setSuccess(text);
    await reload();
  };
  const remove = async () => {
    try {
      setBusy(true);
      await finish((await api.delete(`/machines/${open.machine._id}`)).data.message);
    } catch (err) {
      setProblem(errorMessage(err, "Could not remove the machine."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Punch Machines" subtitle="Face and fingerprint machines that fill in the attendance by themselves.">
        {isHQ && <CompanySelect value={company} onChange={setCompany} />}
        <button type="button" className="btn-outline" onClick={reload} disabled={loading}><Icon name="refresh" size={16} /> Check again</button>
        {isHQ && <button type="button" className="btn-primary" onClick={() => show({ kind: "add", machine: {} })}><Icon name="plus" size={16} /> Add machine</button>}
      </PageHeader>

      <Notice>{error}</Notice>
      <Notice type="success">{success}</Notice>
      {data?.waiting.map((item) => (
        <Notice key={item.serial} type="warning">
          <span className="flex flex-wrap items-center justify-between gap-3">
            <span>A machine with serial number <strong>{item.serial}</strong> is calling but is not added yet ({moment(item.at)}).</span>
            <button type="button" className="btn-outline btn-small" onClick={() => show({ kind: "add", machine: { serial: item.serial } })}>Add it</button>
          </span>
        </Notice>
      ))}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Machines" value={data && machines.length} note={plural(new Set(machines.map((machine) => machine.clientSite)).size, "site")} icon="machine" />
        <StatCard label="Online" value={data && online} note={machines.length ? (online === machines.length ? "All working" : `${machines.length - online} not connected`) : "None added"} tone={machines.length ? (online === machines.length ? "good" : "bad") : undefined} icon="check" />
        <StatCard label="Unknown numbers" value={data && data.unknown.length} note={data?.unknown.length ? "Say who they are below" : "Everyone is known"} tone={data?.unknown.length ? "warn" : "good"} icon="alert" />
        <StatCard label="Last punch" value={data && (data.recent[0] ? inIndia(data.recent[0].at, clock) : "—")} note={data?.recent[0] ? inIndia(data.recent[0].at, date) : "No punches yet"} icon="clock" />
      </div>

      <Panel title="Machines" subtitle="The first punch of a day is the time in, the last one the time out.">
        {machines.length ? (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {machines.map((machine) => {
              const [label, tone] = stateOf(machine);
              return (
                <li key={machine._id} className="min-w-0 rounded-[10px] border border-ink-100 p-4 text-sm dark:border-ink-800">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink-900 dark:text-white">{machine.name}</p>
                      <p className="truncate text-[13px] text-ink-600 dark:text-ink-300">{machine.clientSite}{isHQ ? `, ${companyName(machine.company)}` : ""}</p>
                    </div>
                    <ActionMenu
                      label={`More for ${machine.name}`}
                      items={[
                        { label: "How to connect", icon: "sliders", onClick: () => show({ kind: "setup", machine }) },
                        { label: "Read USB file", icon: "file", onClick: () => show({ kind: "import", machine }) },
                        { label: "Add a number", icon: "user-plus", onClick: () => show({ kind: "number", machine }) },
                        isHQ && { label: "Change", icon: "edit", onClick: () => show({ kind: "add", machine }) },
                        isHQ && { label: "Remove", icon: "trash", danger: true, onClick: () => show({ kind: "remove", machine }) },
                      ]}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Pill tone={tone}>{label}</Pill>
                    {machine.lastSeenAt && <span className="text-xs text-ink-500 dark:text-ink-300">Last seen {moment(machine.lastSeenAt)}</span>}
                  </div>
                  <p className="mt-2 text-xs text-ink-500 dark:text-ink-300">Serial number {machine.serial}</p>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="rounded-lg bg-brand-50/60 px-6 py-8 text-center text-sm text-ink-600 dark:bg-ink-800/40 dark:text-ink-300">
            {loading && !data ? "Loading..." : isHQ ? "No machine is added yet. Buy one that has ADMS or Cloud Server, then choose Add machine." : "There is no machine at your site yet."}
          </div>
        )}
      </Panel>

      {data?.unknown.length > 0 && (
        <Panel title="Numbers nobody knows" subtitle="A machine knows people by number. By default it is the number of the employee ID: UG-1234 is 1234.">
          <ul className="divide-y divide-ink-100 dark:divide-ink-800">
            {data.unknown.map((item) => (
              <li key={`${item.machine} ${item.pin}`} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                <span>
                  <strong className="text-ink-900 dark:text-white">Number {item.pin}</strong>
                  <span className="block text-xs text-ink-500 dark:text-ink-300">{nameOf(item.machine)} · {plural(item.punches, "punch", "punches")} · last {moment(item.last)}</span>
                </span>
                <button type="button" className="btn-soft" aria-label={`Say who number ${item.pin} is`} onClick={() => show({ kind: "number", machine: machines.find((machine) => machine._id === item.machine), pin: item.pin })}>Who is this?</button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {data?.recent.length > 0 && (
        <Panel flush title="Last 50 punches">
          <div className="relative max-h-[460px] overflow-auto">
            <table className="table-cards w-full min-w-[600px] text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="table-head dark:!bg-ink-900"><th className="px-5 py-3">Employee</th><th className="px-3 py-3">Time</th><th className="px-3 py-3">By</th><th className="px-5 py-3">Machine</th></tr>
              </thead>
              <tbody>
                {data.recent.map((punch) => (
                  <tr key={punch._id} className="table-row tabular-nums">
                    <td className="px-5 py-2.5">{punch.name ? <Person name={punch.name} detail={punch.employeeId} /> : <Pill tone="orange">Unknown number {punch.pin}</Pill>}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">{moment(punch.at)}</td>
                    <td className="px-3 py-2.5">{WAYS[punch.way] || "—"}</td>
                    <td className="px-5 py-2.5">{nameOf(punch.machine)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <p className="text-xs text-ink-500 dark:text-ink-300">
        Faces and fingerprints stay inside the machine. The HRMS keeps only the number, the time and how the person punched.
      </p>

      {open?.kind === "add" && <AddMachine machine={open.machine} onClose={() => setOpen(null)} onDone={finish} />}
      {open?.kind === "setup" && <SetupSteps machine={open.machine} address={data.address} onClose={() => setOpen(null)} />}
      {open?.kind === "number" && <PersonOfNumber {...open} onClose={() => setOpen(null)} onDone={finish} />}
      {open?.kind === "import" && <ImportPunches machine={open.machine} onClose={() => setOpen(null)} onDone={finish} />}
      <Modal
        open={open?.kind === "remove"}
        onClose={() => setOpen(null)}
        title="Remove this machine?"
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setOpen(null)}>Go back</button>
            <button type="button" className="btn-danger" disabled={busy} onClick={remove}>Remove</button>
          </>
        }
      >
        <p className="mb-3 text-sm text-ink-600 dark:text-ink-300">{open?.machine?.name} can no longer send punches. Attendance it already filled in stays.</p>
        <Notice>{problem}</Notice>
      </Modal>
    </div>
  );
}
