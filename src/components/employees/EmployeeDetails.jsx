import Badge from "../ui/Badge";
import { employmentType } from "../../data/workOptions";
import { companyName } from "../../data/companies";
import { documentLabel } from "../../utils/documentLabel";
import { getMissingRequiredDocuments } from "../../../server/src/config/requiredDocuments.js";

export const EDITABLE_STATUSES = ["DRAFT", "CORRECTION_REQUIRED"];

export const formatDate = (date) => {
  if (!date) return "—";
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime())
    ? "—"
    : parsed.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
};

const DOCUMENT_STATUS = {
  PENDING: "Pending",
  UPLOADED: "Uploaded",
  VERIFIED: "Approved",
  REJECTED: "Rejected",
};

const HISTORY = {
  EDIT: "Details corrected",
  TRANSFER: "Transferred",
  EXIT: "Exit recorded, last working day",
  EXIT_CANCELLED: "Exit cancelled",
  REJOINED: "Rejoined",
};

const yesNo = (value) => (value ? "Yes" : "No");
const joinText = (...parts) => parts.filter(Boolean).join(", ");
const addressText = (address = {}) =>
  joinText(address.address, address.city, address.district, address.state, address.pin);

function Fields({ title, rows }) {
  return (
    <section>
      <h3 className="card-title mb-3 !text-sm">{title}</h3>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-ink-100 p-3 dark:border-ink-800">
            <dt className="text-xs text-ink-400">{label}</dt>
            <dd className="mt-1 break-words text-sm font-medium text-ink-800 dark:text-ink-100">
              {value || "—"}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// Lists such as education or family. Hidden when nothing has been entered.
function List({ title, items = [], children }) {
  const rows = (items || []).filter(Boolean);
  if (rows.length === 0) return null;

  return (
    <section>
      <h3 className="card-title mb-3 !text-sm">{title}</h3>
      <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100 text-sm text-ink-700 dark:divide-ink-800 dark:border-ink-800 dark:text-ink-200">
        {rows.map((item, index) => (
          <li key={item._id || index} className="flex items-center justify-between gap-3 break-words p-3">
            {children(item)}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function EmployeeDetails({ employee }) {
  const personal = employee.personalDetails || {};
  const job = employee.employmentDetails || {};
  const family = employee.familyDetails || {};
  const other = employee.otherDetails || {};
  const missing = EDITABLE_STATUSES.includes(employee.status)
    ? getMissingRequiredDocuments(employee)
    : [];

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-brand-50 p-4 dark:bg-brand-950">
        <p className="text-xs text-brand-600 dark:text-brand-300">Employee ID</p>
        <p className="mt-1 font-display text-xl font-bold text-ink-900 dark:text-white">
          {employee.employeeId || "Not generated yet"}
        </p>
        <p className="mt-1 text-sm text-ink-600 dark:text-ink-300">
          {personal.name || "Unnamed employee"}
        </p>
      </div>

      {missing.length > 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <strong>Documents still needed:</strong> {missing.join(", ")}
        </p>
      )}

      <Fields
        title="Employment"
        rows={[
          ["Designation", job.designation],
          ["Employment type", employmentType(job.employmentType) || "Not set"],
          ["Company", companyName(job.company)],
          ["Client site", job.clientSite],
          ["Site location", job.siteLocation],
          ["Joining date", formatDate(personal.dateOfJoining || job.joinedAt)],
          ...(employee.earlierService || []).map(({ joined, left }) => [
            "Worked here before",
            `${formatDate(joined)} to ${formatDate(left)}`,
          ]),
          ["Offer letter date", formatDate(job.offerLetterDate)],
          ["Account", employee.isActive ? "Active" : "Inactive"],
        ]}
      />

      <Fields
        title="Personal particulars"
        rows={[
          ["Aliases", personal.aliases],
          ["Son / Daughter / Wife of", personal.fatherMotherSpouseName],
          ["Date of birth", formatDate(personal.dob)],
          ["Birth place", joinText(personal.birthPlace, personal.state)],
          ["Blood group", personal.bloodGroup],
          ["Nationality", personal.nationality],
          ["Religion", personal.religion],
          ["Category", personal.category],
          ["Identification marks", personal.identificationMarks],
          [
            "Next of kin",
            joinText(personal.nextKin?.name, personal.nextKin?.relationship, personal.nextKin?.address),
          ],
        ]}
      />

      <Fields
        title="Address and contact"
        rows={[
          ["Present address", addressText(employee.addresses?.present)],
          ["Permanent address", addressText(employee.addresses?.permanent)],
          ["Present phone", employee.addresses?.present?.phoneNo],
          ["Permanent phone", employee.addresses?.permanent?.phoneNo],
          ["Personal email", other.personalEmailAddress],
          ["Hobbies and interests", other.hobbiesInterests],
          ["Awards and achievements", other.awardsAchievements],
          ["Declaration accepted", other.declarationAccepted && "Yes"],
          ["Date of birth proof held on", formatDate(other.dateOfBirthProofDate)],
        ]}
      />

      <List title="Identity details" items={other.identityDocuments}>
        {(item) => (
          <>
            <span className="font-medium">{item.documentType}</span>
            <span>
              {item.idNumber || "—"}
              {item.validUpto && ` · valid up to ${formatDate(item.validUpto)}`}
            </span>
          </>
        )}
      </List>

      <List title="Education" items={employee.educationDetails}>
        {(item) => (
          <>
            <span className="font-medium">{item.degreeExamPassed || "—"}</span>
            <span className="text-right">{joinText(item.institution, item.percentageOfMarks && `${item.percentageOfMarks}%`)}</span>
          </>
        )}
      </List>

      <List title="Training and membership" items={employee.trainingMemberships}>
        {(item) => (
          <>
            <span className="font-medium">{item.natureOfTrainingMembership || "—"}</span>
            <span className="text-right">{joinText(item.institution, item.durationOfTraining)}</span>
          </>
        )}
      </List>

      <List title="Languages known" items={employee.languagesKnown}>
        {(item) => (
          <>
            <span className="font-medium">{item.language || "—"}</span>
            <span className="text-right">
              Speak: {yesNo(item.speak)} · Read: {yesNo(item.read)} · Write: {yesNo(item.write)}
            </span>
          </>
        )}
      </List>

      <List title="Previous employment" items={employee.previousEmployments}>
        {(item) => (
          <>
            <span className="font-medium">{item.employerName || "—"}</span>
            <span className="text-right">
              {joinText(item.natureOfWork, `${formatDate(item.from)} to ${formatDate(item.to)}`)}
            </span>
          </>
        )}
      </List>

      <List
        title="Family"
        items={[
          family.spouse?.name && { ...family.spouse, relationship: "Spouse" },
          ...(family.children || []).map((child) => ({ ...child, relationship: "Child" })),
          ...(family.parentsAndDependents || []),
        ]}
      >
        {(item) => (
          <>
            <span className="font-medium">{item.name || "—"}</span>
            <span className="text-right">{joinText(item.relationship, item.occupation)}</span>
          </>
        )}
      </List>

      <List title="History" items={[...(employee.history || [])].reverse()}>
        {(item) => (
          <div className="min-w-0">
            <p className="font-medium">
              {HISTORY[item.type]}
              {item.date && `, ${formatDate(item.date)}`}
            </p>
            {(item.changes || []).map((change) => (
              <p key={change.label} className="mt-1 text-xs">
                {change.label}: {change.from && `${change.from} → `}
                {change.to || "removed"}
              </p>
            ))}
            {item.note && <p className="mt-1 text-xs">{item.note}</p>}
            <p className="mt-1 text-xs text-ink-400">
              By {item.byName || "HQ"} on {formatDate(item.at)}
            </p>
          </div>
        )}
      </List>

      <List title="Uploaded documents" items={employee.uploadedDocuments}>
        {(item) => (
          <>
            <span className="font-medium">{documentLabel(item, employee.educationDetails)}</span>
            <Badge status={DOCUMENT_STATUS[item.status] || item.status} />
          </>
        )}
      </List>
    </div>
  );
}
