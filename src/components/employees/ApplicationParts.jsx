import { useState } from "react";
import Icon from "../ui/Icon";
import Panel from "../ui/Panel";

// The joining form, one part at a time
export const PARTS = [
  ["job", "Job details"],
  ["personal", "Personal details"],
  ["address", "Address"],
  ["family", "Family"],
  ["education", "Education"],
  ["work", "Past work"],
  ["ids", "ID numbers"],
  ["policies", "Policies"],
  ["documents", "Documents"],
  ["photo", "Photo"],
  ["signature", "Signature"],
];

const DOCUMENT_PARTS = { Photograph: "photo", "Employee Signature": "signature" };

// What the server asks for before it accepts the form: [[part, what is missing]]
export const stillNeeded = ({ form, company, site, requiredDocuments, hasDocument }) => {
  const personal = form.personalDetails;
  return [
    ["job", "Company", company],
    ["job", "Client site", site.trim()],
    ["job", "Designation", form.employmentDetails.designation.trim()],
    ["job", "Employment type", form.employmentDetails.employmentType],
    ["personal", "Full name", personal.name.trim()],
    ["personal", "Date of joining", personal.dateOfJoining],
    ["personal", "Date of birth", personal.dob],
    ["address", "Phone number", form.addresses.present.phoneNo.trim()],
    ["ids", "Declaration", form.otherDetails.declarationAccepted],
    ...requiredDocuments.map((name) => [DOCUMENT_PARTS[name] || "documents", name, hasDocument(name)]),
  ]
    .filter(([, , value]) => !value)
    .map(([part, label]) => [part, label]);
};

// Parts that are finished: nothing missing, and for the ones that may stay
// empty, something filled in.
export const finishedParts = (form, needed) => {
  const { familyDetails: family, policyAcceptance: policies, employeeDeclaration: declaration } = form;
  const filled = {
    family: family.spouse.name || family.children.length || family.parentsAndDependents.length,
    education: form.educationDetails.length || form.trainingMemberships.length || form.languagesKnown.length,
    work: form.previousEmployments.length,
    policies:
      policies.termsAndConditions && policies.leavePolicy && policies.dutyAndOvertimePolicy &&
      policies.penaltiesAndPunishmentPolicy && declaration.noBribe && declaration.noCriminalCase && declaration.noAlcoholOrDrugs,
  };
  return PARTS.map(([key]) => key).filter(
    (key) => !needed.some(([part]) => part === key) && (!(key in filled) || filled[key])
  );
};

export function PartList({ part, done, onSelect }) {
  const [open, setOpen] = useState(false); // the list is folded on small screens
  const share = Math.round((done.length / PARTS.length) * 100);
  const current = PARTS.findIndex(([key]) => key === part);

  return (
    <nav aria-label="Parts of the form" className="card overflow-hidden xl:sticky xl:top-20">
      <div className="p-4">
        <div className="mb-2 flex justify-between text-[13px] font-semibold text-ink-900 dark:text-white">
          <span>{done.length} of {PARTS.length} parts done</span>
          <span>{share}%</span>
        </div>
        <div className="h-2 rounded-full bg-ink-100 dark:bg-ink-800" aria-hidden="true">
          <div className="h-2 rounded-full bg-[#2F8A2B]" style={{ width: `${share}%` }} />
        </div>
        <button
          type="button"
          aria-expanded={open}
          className="btn-soft mt-3 w-full !justify-between xl:hidden"
          onClick={() => setOpen(!open)}
        >
          Part {current + 1} of {PARTS.length}: {PARTS[current][1]}
          <Icon name="down" size={16} className={open ? "rotate-180" : ""} />
        </button>
      </div>
      <ol className={`space-y-px px-2 pb-2.5 ${open ? "" : "hidden"} xl:block`}>
        {PARTS.map(([key, label], index) => {
          const active = key === part;
          const finished = done.includes(key);
          return (
            <li key={key}>
              <button
                type="button"
                aria-current={active ? "step" : undefined}
                onClick={() => {
                  setOpen(false);
                  onSelect(key);
                }}
                className={`flex min-h-11 w-full items-center gap-3 rounded-[9px] px-2.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                  active
                    ? "bg-brand-50 font-semibold text-brand-700 dark:bg-ink-800 dark:text-white"
                    : "font-medium text-ink-600 hover:bg-ink-50 dark:text-ink-300 dark:hover:bg-ink-800/60"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    finished
                      ? "bg-[#2F8A2B] text-white"
                      : active
                        ? "bg-brand-700 text-white dark:bg-brand-500"
                        : "bg-ink-100 text-ink-600 dark:bg-ink-800 dark:text-ink-300"
                  }`}
                >
                  {finished ? <Icon name="tick" size={14} /> : index + 1}
                </span>
                {label}
                {finished && <span className="sr-only">, done</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function NeededList({ needed, onSelect, children }) {
  return (
    <Panel
      className="xl:sticky xl:top-20"
      title={needed.length ? "Still needed to submit" : "Ready to submit"}
      subtitle={needed.length ? "Tap one to go there" : "Everything HQ needs is filled in"}
    >
      <ul className="space-y-2">
        {needed.map(([part, label]) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => onSelect(part)}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-[10px] border border-[#F3C79F] bg-[#FEF4EA] px-3.5 text-left text-sm font-medium text-[#7A3500] transition hover:bg-[#FEE3CB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-900"
            >
              {label} <Icon name="right" size={14} className="shrink-0" />
            </button>
          </li>
        ))}
      </ul>
      {children}
    </Panel>
  );
}
