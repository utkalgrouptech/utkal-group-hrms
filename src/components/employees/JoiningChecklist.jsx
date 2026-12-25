const CHECKLIST = [
  ["joiningForm", "Joining Form"],
  ["employeeDetailsServiceRecord", "Employee Details & Service Record"],
  ["termsAndConditionAcceptance", "Terms & Condition Acceptance"],
  ["annexure1", "Annexure-1"],
  ["penaltiesAndPunishmentAcceptance", "Penalties & Punishment Policy Acceptance"],
  ["ppeAndUniformAcceptance", "PPE & Uniform Acceptance"],
  ["acceptanceOfPolicies", "Acceptance of Policies"],
  ["exitForm", "Exit Form"],
  ["employeeDocuments", "Employee Documents"],
  ["aadhaarCardCopy", "Aadhaar Card Copy"],
  ["panCardCopy", "PAN Card Copy"],
  ["passportPhotographs", "Passport Size Photographs - 4"],
  ["bankDetailProof", "Bank Detail Proof"],
  ["educationCertificateCopy", "Education Certificate"],
  ["medicalFitnessCertificate", "Medical Fitness Certificate"],
  ["policeVerification", "Police Verification"],
  ["selfDeclaration", "Self Declaration Form (Hand Written)"],
  ["offerLetterAcceptanceCopy", "Offer Letter Acceptance"],
  ["inductionRegistrationFeeStructure", "Induction / Registration Fee Structure"],
  ["salaryBreakupSheet", "Salary Breakup Sheet"],
  ["annexureDetails", "Annexure Details"],
  ["leaveCriteria", "Leave Criteria"],
];

export const CHECKLIST_SIZE = CHECKLIST.length;
export const answeredCount = (answers) =>
  CHECKLIST.filter(([key]) => typeof answers?.[key] === "boolean").length;

// Page 1 of the joining kit, filled in by HQ while verifying an application.
// `onAnswer(key, answer)` saves each answer as soon as it is chosen.
export default function JoiningChecklist({ answers, onAnswer }) {
  return (
    <section className="overflow-hidden rounded-xl border border-ink-200 dark:border-ink-700">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-brand-50 p-4 dark:bg-ink-800/60">
        <div>
          <h3 className="card-title">Joining Kit Checklist</h3>
          <p className="mt-0.5 text-xs text-ink-500 dark:text-ink-300">
            Each answer is saved as you select it.
          </p>
        </div>
        <span className="text-xs font-medium text-ink-600 dark:text-ink-300">
          {answeredCount(answers)} of {CHECKLIST_SIZE} answered
        </span>
      </div>

      <ol className="grid grid-cols-1 gap-x-8 border-t border-ink-200 px-4 py-2 dark:border-ink-700 2xl:grid-cols-2">
        {CHECKLIST.map(([key, label], index) => (
          <li
            key={key}
            className="flex items-center justify-between gap-4 border-b border-ink-100 py-2.5 text-sm text-ink-700 dark:border-ink-800 dark:text-ink-200"
          >
            <span>
              {index + 1}. {label}
            </span>
            <span
              role="radiogroup"
              aria-label={label}
              className="flex shrink-0 gap-4"
            >
              {[true, false].map((answer) => (
                <label
                  key={String(answer)}
                  className="flex cursor-pointer items-center gap-1.5"
                >
                  <input
                    type="radio"
                    name={`checklist-${key}`}
                    checked={answers?.[key] === answer}
                    onChange={() => onAnswer(key, answer)}
                    className="h-4 w-4 accent-brand-600"
                  />
                  {answer ? "Yes" : "No"}
                </label>
              ))}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
