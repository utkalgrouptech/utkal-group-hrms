// What HQ can do with an approved employee: correct details, transfer, exit.
import { useEffect, useState } from "react";
import api from "../../api/axios";
import { EMPLOYMENT_TYPES } from "../../data/workOptions";
import { COMPANIES } from "../../data/companies";
import { errorMessage, todayStr } from "../../utils/format";
import FormField from "../ui/FormField";
import Modal from "../ui/Modal";
import Notice from "../ui/Notice";

export const EXIT_TYPES = {
  RESIGNED: "Resigned",
  TERMINATED: "Terminated",
  ABSCONDED: "Left without notice",
  CONTRACT_ENDED: "Contract ended",
  RETIRED: "Retired",
  DECEASED: "Deceased",
};

const nameOf = (employee) => employee.personalDetails?.name || "Employee";

// A dialog with one form. `send` does the request; its message goes to onDone.
function FormModal({ title, employee, submitLabel, send, onClose, onDone, wide, danger, children }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    try {
      setSaving(true);
      setError("");
      const { data } = await send();
      onDone(data.message);
    } catch (err) {
      setError(errorMessage(err, "Could not save. Please try again."));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      wide={wide}
      title={title}
      subtitle={`${nameOf(employee)} · ${employee.employeeId || ""}`}
      onClose={onClose}
      footer={
        <>
          {/* Next to the button, so it is seen without scrolling up */}
          {error && (
            <p role="alert" className="mr-auto self-center text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <button type="button" className="btn-outline" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="employment-form"
            className={danger ? "btn-danger" : "btn-primary"}
            disabled={saving}
          >
            {saving ? "Saving..." : submitLabel}
          </button>
        </>
      }
    >
      <form id="employment-form" onSubmit={submit} className="space-y-5">
        {children}
      </form>
    </Modal>
  );
}

const ADDRESS_FIELDS = [
  ["address", "Address"],
  ["city", "City"],
  ["district", "District"],
  ["state", "State"],
  ["pin", "PIN"],
  ["phoneNo", "Phone number"],
];
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const readPath = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);
const day = (value) => (value ? new Date(value).toISOString().slice(0, 10) : "");

const PERSONAL_FIELDS = [
  { path: "personalDetails.name", label: "Full name", required: true },
  { path: "personalDetails.fatherMotherSpouseName", label: "Son / Daughter / Wife of" },
  { path: "personalDetails.dob", label: "Date of birth", type: "date", required: true },
  { path: "personalDetails.dateOfJoining", label: "Date of joining", type: "date", required: true },
  { path: "employmentDetails.employmentType", label: "Employment type", options: Object.entries(EMPLOYMENT_TYPES) },
  { path: "personalDetails.bloodGroup", label: "Blood group", options: BLOOD_GROUPS },
  { path: "otherDetails.personalEmailAddress", label: "Personal email", type: "email" },
  { path: "whatsappNumber", label: "WhatsApp number", type: "tel", hint: "Empty = the phone number below" },
  { path: "personalDetails.nextKin.name", label: "Next of kin" },
  { path: "personalDetails.nextKin.relationship", label: "Relationship" },
  { path: "personalDetails.nextKin.address", label: "Next of kin address", className: "sm:col-span-2" },
];
const addressFields = (kind) =>
  ADDRESS_FIELDS.map(([key, label]) => ({
    path: `addresses.${kind}.${key}`,
    label,
    required: kind === "present" && key === "phoneNo",
    className: key === "address" ? "sm:col-span-2" : "",
  }));
const GROUPS = [
  ["Personal details", PERSONAL_FIELDS],
  ["Present address", addressFields("present")],
  ["Permanent address", addressFields("permanent")],
];
const ID_TYPES = ["Aadhaar Card", "PAN Card"];

export function CorrectDetails({ employee, onClose, onDone }) {
  const [original] = useState(() =>
    Object.fromEntries(
      GROUPS.flatMap(([, fields]) => fields).map(({ path, type }) => {
        const value = readPath(employee, path);
        return [path, type === "date" ? day(value) : String(value ?? "")];
      })
    )
  );
  const [originalIds] = useState(() =>
    Object.fromEntries(
      ID_TYPES.map((type) => [
        type,
        employee.otherDetails?.identityDocuments?.find((item) => item.documentType === type)
          ?.idNumber || "",
      ])
    )
  );
  const [fields, setFields] = useState(original);
  const [identity, setIdentity] = useState(originalIds);
  const [note, setNote] = useState("");

  const changedOnly = (now, before) =>
    Object.fromEntries(Object.entries(now).filter(([key, value]) => value !== before[key]));

  return (
    <FormModal
      wide
      title="Edit employee details"
      employee={employee}
      submitLabel="Save changes"
      onClose={onClose}
      onDone={onDone}
      send={() =>
        api.patch(`/employees/${employee._id}/details`, {
          fields: changedOnly(fields, original),
          identity: changedOnly(identity, originalIds),
          note,
        })
      }
    >
      <p className="text-sm text-ink-600 dark:text-ink-300">
        Every change is kept in the employee&apos;s history. To change the company, site or
        designation, use Transfer.
      </p>
      {GROUPS.map(([title, list]) => (
        <fieldset key={title}>
          <legend className="card-title mb-3 !text-sm">{title}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {list.map(({ path, options, ...field }) => (
              <FormField
                key={path}
                {...field}
                value={fields[path]}
                onChange={(e) => setFields({ ...fields, [path]: e.target.value })}
              >
                {options && [
                  <option key="" value="">Not known</option>,
                  // Keep an older value that is not in the list
                  ...(Array.isArray(options[0]) ? options : [...new Set([...options, original[path]].filter(Boolean))].map((option) => [option, option])).map(([key, name]) => (
                    <option key={key} value={key}>{name}</option>
                  )),
                ]}
              </FormField>
            ))}
          </div>
        </fieldset>
      ))}
      <fieldset>
        <legend className="card-title mb-3 !text-sm">Identity numbers</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {ID_TYPES.map((type) => (
            <FormField
              key={type}
              label={`${type} number`}
              value={identity[type]}
              onChange={(e) => setIdentity({ ...identity, [type]: e.target.value })}
            />
          ))}
        </div>
      </fieldset>
      <FormField
        label="Note (optional)"
        placeholder="Why this was changed"
        maxLength={300}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
    </FormModal>
  );
}

export function Transfer({ employee, onClose, onDone }) {
  const job = employee.employmentDetails || {};
  const [form, setForm] = useState({
    company: job.company || "",
    clientSite: job.clientSite || "",
    siteLocation: job.siteLocation || "",
    designation: job.designation || "",
    effectiveDate: todayStr(),
    reason: "",
  });
  const [admins, setAdmins] = useState([]);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  useEffect(() => {
    api
      .get("/admins")
      .then(({ data }) => setAdmins(data.admins || []))
      .catch(() => {}); // only used for suggestions
  }, []);

  const sites = [
    ...new Set(
      admins
        .filter((admin) => admin.assignedSite && admin.assignedCompany === form.company)
        .map((admin) => admin.assignedSite)
    ),
  ].sort();
  const unknownSite =
    form.clientSite.trim() && admins.length > 0 && !sites.includes(form.clientSite.trim());

  return (
    <FormModal
      wide
      title="Transfer employee"
      employee={employee}
      submitLabel="Transfer"
      onClose={onClose}
      onDone={onDone}
      send={() => api.post(`/employees/${employee._id}/transfer`, form)}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Company" required value={form.company} onChange={set("company")}>
          {COMPANIES.map(({ code, name }) => (
            <option key={code} value={code}>{name}</option>
          ))}
        </FormField>
        <div>
          <FormField label="Client site" required maxLength={120} list="transfer-sites" value={form.clientSite} onChange={set("clientSite")} />
          <datalist id="transfer-sites">
            {sites.map((site) => <option key={site} value={site} />)}
          </datalist>
        </div>
        <FormField label="Site location" maxLength={200} value={form.siteLocation} onChange={set("siteLocation")} />
        <FormField label="Designation" required maxLength={120} value={form.designation} onChange={set("designation")} />
        <FormField label="Transfer date" type="date" required max={todayStr()} value={form.effectiveDate} onChange={set("effectiveDate")} />
        <FormField label="Reason" required maxLength={500} value={form.reason} onChange={set("reason")} />
      </div>
      {unknownSite && (
        <Notice type="warning">
          No Site HR account uses this site name for this company. Check the spelling, or nobody
          at the site will see this employee.
        </Notice>
      )}
      <ul className="list-disc space-y-1 pl-5 text-sm text-ink-600 dark:text-ink-300">
        <li>The employee ID stays the same.</li>
        <li>Attendance and leave from the transfer date on move to the new site.</li>
        <li>The payslip for that month is made under the new company.</li>
      </ul>
    </FormModal>
  );
}

// Turning an inactive employee active again. Someone who left gets a new
// joining date; someone switched off by mistake keeps the old one.
export function Rejoin({ employee, onClose, onDone }) {
  const past = [...(employee.history || [])].reverse().find((entry) => ["EXIT", "EXIT_CANCELLED", "REJOINED"].includes(entry.type));
  const hasLeft = past?.type === "EXIT";
  const [again, setAgain] = useState(true);
  const [joiningDate, setJoiningDate] = useState(todayStr());
  const joined = day(employee.personalDetails?.dateOfJoining);
  const left = hasLeft ? past.date : day(employee.deactivatedAt);
  const show = (date) => date.split("-").reverse().join("-");

  return (
    <FormModal
      title="Make active again"
      employee={employee}
      submitLabel="Make active"
      onClose={onClose}
      onDone={onDone}
      send={() => api.patch(`/employees/${employee._id}/activate`, again ? { joiningDate } : {})}
    >
      <p className="text-sm text-ink-600 dark:text-ink-300">
        Joined on {joined ? show(joined) : "an unknown date"}{left && `, ${hasLeft ? "last working day" : "inactive since"} ${show(left)}`}.
      </p>
      {!hasLeft && (
        <fieldset className="space-y-1">
          <legend className="label">What happened?</legend>
          {[[true, "They left and are joining again"], [false, "They never left, it was switched off by mistake"]].map(([value, label]) => (
            <label key={label} className="flex min-h-10 items-center gap-2.5 text-sm text-ink-700 dark:text-ink-200">
              <input type="radio" name="rejoin" checked={again === value} onChange={() => setAgain(value)} />
              {label}
            </label>
          ))}
        </fieldset>
      )}
      {again && (
        <>
          <FormField label="New joining date" type="date" required value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} />
          <Notice type="warning">
            Leave, service and gratuity are counted from this date. The earlier dates stay in the
            history. Check their site, salary and bank details afterwards.
          </Notice>
        </>
      )}
    </FormModal>
  );
}

export function RecordExit({ employee, onClose, onDone }) {
  const [form, setForm] = useState({
    type: "RESIGNED",
    lastWorkingDay: employee.isActive ? todayStr() : day(employee.deactivatedAt) || todayStr(),
    reason: "",
  });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <FormModal
      danger
      title="Record exit"
      employee={employee}
      submitLabel="Record exit"
      onClose={onClose}
      onDone={onDone}
      send={() => api.post("/exits", { ...form, employee: employee._id })}
    >
      <FormField label="How they are leaving" required value={form.type} onChange={set("type")}>
        {Object.entries(EXIT_TYPES).map(([value, label]) => (
          <option key={value} value={value}>{label}</option>
        ))}
      </FormField>
      <FormField
        label="Last working day"
        type="date"
        required
        value={form.lastWorkingDay}
        onChange={set("lastWorkingDay")}
        hint="They stay active until this day ends, then turn inactive by themselves."
      />
      <FormField label="Reason" rows={3} required maxLength={480} value={form.reason} onChange={set("reason")} />
      <Notice type="warning">
        Mark their attendance up to the last working day first. It cannot be marked after they
        turn inactive.
      </Notice>
    </FormModal>
  );
}
