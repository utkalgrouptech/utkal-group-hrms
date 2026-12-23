import { DECLARATION, DOB_DECLARATION } from "../../../server/src/services/joiningKitText.js";
import { dateInWords } from "../../../server/src/utils/dateInWords.js";

const BLANK = "........................";
const showDate = (value) => (value ? value.split("-").reverse().join("/") : BLANK);

// The declaration under "Other Details" in the joining kit. The date of birth
// comes from Personal Particulars; submitting needs the box ticked.
export default function OtherDetailsDeclaration({ dob, details, showError, onChange }) {
  const [before, afterDate, afterFigure, afterWords] = DOB_DECLARATION;
  const proofDate = details.dateOfBirthProofDate || "";

  return (
    <div
      id="other-details-declaration"
      className="scroll-mt-24 space-y-4 rounded-xl border border-ink-200 p-4 text-sm leading-6 text-ink-700 dark:border-ink-700 dark:text-ink-200"
    >
      <h3 className="font-semibold text-ink-800 dark:text-ink-100">Declaration</h3>

      <p>{DECLARATION}</p>
      <p>
        {before}
        <strong>{showDate(proofDate)}</strong>
        {afterDate}
        <strong>{showDate(dob)}</strong>
        {afterFigure}
        <strong>{dateInWords(dob) || BLANK}</strong>
        {afterWords}
      </p>

      <label className="block max-w-sm">
        <span className="label">Certificate / Medical Examination held on</span>
        <input
          type="date"
          className="input"
          value={proofDate}
          onChange={(event) => onChange("dateOfBirthProofDate", event.target.value)}
        />
      </label>

      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          className="mt-1"
          checked={Boolean(details.declarationAccepted)}
          aria-describedby={showError ? "declaration-error" : undefined}
          onChange={(event) => onChange("declarationAccepted", event.target.checked)}
        />
        <span>
          The employee has read and accepts this declaration.
          <span className="ml-1 text-red-600 dark:text-red-400">*</span>
        </span>
      </label>

      {showError && (
        <p id="declaration-error" role="alert" className="text-red-700 dark:text-red-300">
          Tick this box before submitting the application.
        </p>
      )}
    </div>
  );
}
