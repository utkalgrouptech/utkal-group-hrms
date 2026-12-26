import { useState } from "react";
import api from "../api/axios";
import { COMPANIES } from "../data/companies";
import useApi from "../hooks/useApi";
import { errorMessage } from "../utils/format";
import EmployeeSelect from "./ui/EmployeeSelect";
import FormField from "./ui/FormField";
import Modal from "./ui/Modal";
import Notice from "./ui/Notice";

// A dialog with one form. `send` returns the reply of the server.
function FormDialog({ title, subtitle, button, ready = true, send, onClose, onDone, children }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event) => {
    event.preventDefault();
    try {
      setSaving(true);
      setError("");
      const { data } = await send();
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
      title={title}
      subtitle={subtitle}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button type="submit" form="machine-form" className="btn-primary" disabled={saving || !ready}>{saving ? "Working..." : button}</button>
        </>
      }
    >
      <form id="machine-form" onSubmit={submit} className="space-y-4">
        {children}
        <Notice>{error}</Notice>
      </form>
    </Modal>
  );
}

export function AddMachine({ machine, onClose, onDone }) {
  const [form, setForm] = useState({ serial: machine.serial || "", name: machine.name || "", company: machine.company || "", clientSite: machine.clientSite || "" });
  const { data } = useApi("/employees/attendance-roster"); // only for the site names
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  const sites = [
    ...new Set(
      (data?.employees || [])
        .map((employee) => employee.employmentDetails || {})
        .filter((job) => job.clientSite && (!form.company || job.company === form.company))
        .map((job) => job.clientSite)
    ),
  ].sort();
  const moved = machine._id && (form.company !== machine.company || form.clientSite.trim() !== machine.clientSite);

  return (
    <FormDialog
      title={machine._id ? "Change machine" : "Add machine"}
      button={machine._id ? "Save" : "Add machine"}
      send={() => (machine._id ? api.put(`/machines/${machine._id}`, form) : api.post("/machines", form))}
      onClose={onClose}
      onDone={onDone}
    >
      <FormField label="Serial number" required hint="On the back of the machine, or in its menu under System Info" value={form.serial} onChange={set("serial")} />
      <FormField label="Name" required maxLength={60} placeholder="Such as Main gate" value={form.name} onChange={set("name")} />
      <FormField label="Company" required value={form.company} onChange={set("company")}>
        <option value="">Choose company</option>
        {COMPANIES.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
      </FormField>
      <div>
        <FormField label="Site" required maxLength={120} list="machine-sites" value={form.clientSite} onChange={set("clientSite")} />
        <datalist id="machine-sites">{sites.map((site) => <option key={site} value={site} />)}</datalist>
      </div>
      {data && form.company && form.clientSite.trim() && !sites.includes(form.clientSite.trim()) && (
        <Notice type="warning">No employee of this company works at a site with this name. Check the spelling.</Notice>
      )}
      {moved && <Notice type="warning">Numbers given to people by hand on this machine are cleared when it moves.</Notice>}
    </FormDialog>
  );
}

export function PersonOfNumber({ machine, pin = "", onClose, onDone }) {
  const [form, setForm] = useState({ pin, employee: "" });
  return (
    <FormDialog
      title={pin ? `Who is number ${pin}?` : "Add a number"}
      subtitle={machine.name}
      button="Save"
      send={() => api.post(`/machines/${machine._id}/number`, form)}
      onClose={onClose}
      onDone={onDone}
    >
      {!pin && <FormField label="Number on the machine" required inputMode="numeric" value={form.pin} onChange={(event) => setForm({ ...form, pin: event.target.value })} />}
      <div>
        <label className="label" htmlFor="number-employee">Employee *</label>
        <EmployeeSelect id="number-employee" value={form.employee} onChange={(employee) => setForm({ ...form, employee })} />
      </div>
      <p className="text-xs text-ink-500 dark:text-ink-300">Only needed when the number is not the one in the employee ID. Punches already received are used too.</p>
      {machine.people?.length > 0 && (
        <p className="text-xs text-ink-500 dark:text-ink-300">Set by hand so far: {machine.people.map((item) => `${item.pin} is ${item.name}`).join(", ")}.</p>
      )}
    </FormDialog>
  );
}

export function ImportPunches({ machine, onClose, onDone }) {
  const [file, setFile] = useState(null);
  return (
    <FormDialog
      title="Read USB file"
      subtitle={machine.name}
      button="Read file"
      ready={Boolean(file)}
      send={async () => api.post(`/machines/${machine._id}/import`, await file.text(), { headers: { "Content-Type": "text/plain" } })}
      onClose={onClose}
      onDone={onDone}
    >
      <p className="text-sm text-ink-600 dark:text-ink-300">
        For a site without internet. On the machine choose USB Manager, Download, Attendance Data. The file on the USB stick ends in attlog.dat.
      </p>
      <FormField label="Attendance file" type="file" accept=".dat,.txt" required onChange={(event) => setFile(event.target.files[0] || null)} />
      <p className="text-xs text-ink-500 dark:text-ink-300">Punches that were read before are skipped. Attendance is filled in for the last 31 days.</p>
    </FormDialog>
  );
}

export function SetupSteps({ machine, address, onClose }) {
  const url = new URL(address);
  const secure = url.protocol === "https:";
  return (
    <Modal open wide onClose={onClose} title="How to connect" subtitle={`${machine.name} · ${machine.serial}`} footer={<button type="button" className="btn-primary" onClick={onClose}>OK</button>}>
      <div className="space-y-5 text-sm text-ink-700 dark:text-ink-200">
        <ol className="list-decimal space-y-2 pl-5">
          <li>Connect the machine to the internet: Menu, Comm., Ethernet or Wi-Fi.</li>
          <li>Open Menu, Comm., Cloud Server Setting. On some machines it is called ADMS.</li>
          <li>Enter the values below and save. The machine shows as Online here within a minute or two.</li>
          <li>Add each person on the machine: Menu, User Mgt, New User. As User ID type the number of their employee ID, then take the face or fingerprint.</li>
        </ol>
        <dl className="divide-y divide-ink-100 rounded-lg border border-ink-100 dark:divide-ink-800 dark:border-ink-800">
          {[
            ["Server address", url.hostname],
            ["Server port", url.port || (secure ? "443" : "80")],
            ["HTTPS", secure ? "On" : "Off"],
            ["Proxy", "Off"],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 px-4 py-2.5">
              <dt className="text-ink-600 dark:text-ink-300">{label}</dt>
              <dd className="font-semibold text-ink-900 dark:text-white">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-[13px] text-ink-600 dark:text-ink-300">
          Menu names differ a little from model to model. Before taking a face or fingerprint, get the person&apos;s written
          consent. Anyone who does not agree is marked by hand on the Attendance page.
        </p>
      </div>
    </Modal>
  );
}
