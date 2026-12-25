import { useCallback, useEffect, useState } from "react";
import api from "../../api/axios";
import { ROLES, useAuth } from "../../context/AuthContext";
import { companyName } from "../../data/companies";
import { documentLabel } from "../../utils/documentLabel";
import { errorMessage } from "../../utils/format";
import {
  REQUIRED_EMPLOYEE_DOCUMENTS,
  getMissingRequiredDocuments,
} from "../../../server/src/config/requiredDocuments.js";
import { formatDate } from "../employees/EmployeeDetails";
import JoiningChecklist, { CHECKLIST_SIZE, answeredCount } from "../employees/JoiningChecklist";
import Notice from "../ui/Notice";
import Pill from "../ui/Pill";
import Tabs from "../ui/Tabs";
import DocumentReview from "./DocumentReview";

const STATUS = {
  DRAFT: ["Draft", "gray"],
  SUBMITTED: ["Submitted", "blue"],
  UNDER_VERIFICATION: ["Under verification", "blue"],
  CORRECTION_REQUIRED: ["Sent back", "orange"],
  APPROVED: ["Approved", "green"],
  REJECTED: ["Rejected", "red"],
};

// The three decisions that need a reason in writing
const DECISIONS = {
  CORRECT: {
    label: "What should Site HR correct? *",
    button: "Send back",
    path: "request-correction",
    body: (remarks) => ({ remarks }),
    done: "Application sent back to Site HR for correction.",
  },
  REJECT: {
    label: "Reason for rejecting the application *",
    button: "Reject application",
    danger: true,
    path: "reject",
    body: (rejectionReason) => ({ rejectionReason }),
    done: "Application rejected.",
  },
  EXCEPTION: {
    label: "Some required documents are not verified. Why is this employee approved anyway? *",
    button: "Approve with exception",
  },
};

/**
 * One application with everything HQ checks before approving it.
 * @param onChange  called after anything is saved, to load the list again
 */
export default function ApplicationReview({ employeeId, onChange }) {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;

  const [employee, setEmployee] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [tab, setTab] = useState("documents");
  const [decision, setDecision] = useState(null); // { type, remarks }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    const [details, files] = await Promise.all([
      api.get(`/employees/${employeeId}`),
      api.get(`/employees/${employeeId}/documents`),
    ]);
    setEmployee(details.data.employee);
    setDocuments(files.data.documents || []);
  }, [employeeId]);

  useEffect(() => {
    load().catch((err) => setError(errorMessage(err, "Unable to load this application.")));
  }, [load]);

  // Runs one change, then shows the application as it is now
  const save = async (work, message) => {
    try {
      setBusy(true);
      setError("");
      setSuccess("");
      const response = await work();
      await load();
      setDecision(null);
      setSuccess(typeof message === "function" ? message(response.data) : message);
      onChange();
      return true;
    } catch (err) {
      setError(errorMessage(err, "Unable to save. Please try again."));
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!employee) {
    return error ? <Notice>{error}</Notice> : <p className="py-20 text-center text-sm text-ink-500">Loading application...</p>;
  }

  const { status } = employee;
  const underReview = status === "UNDER_VERIFICATION";
  const hasChecklist = ["UNDER_VERIFICATION", "APPROVED"].includes(status);

  // Rejected copies that were replaced, and optional documents, do not block approval.
  const missing = getMissingRequiredDocuments({ uploadedDocuments: documents }, ["VERIFIED"]);
  const required = REQUIRED_EMPLOYEE_DOCUMENTS.length;
  const verified = required - missing.length;

  // Rejected documents that have no newer copy, as the remarks for Site HR
  const rejected = documents.filter(
    (document) =>
      document.status === "REJECTED" &&
      !documents.some(
        (other) =>
          other._id !== document._id &&
          other.documentName === document.documentName &&
          ["UPLOADED", "VERIFIED"].includes(other.status)
      )
  );
  const rejectedText = rejected
    .map((document) => `${documentLabel(document, employee.educationDetails)}: ${document.remarks}`)
    .join("\n");

  const send = (path, body) => api.patch(`/employees/${employeeId}/${path}`, body);

  const decideDocument = (document, newStatus, remarks) =>
    save(
      () => send(`documents/${document._id}/status`, { status: newStatus, remarks }),
      newStatus === "REJECTED"
        ? "Document rejected. When you have checked everything, use Send back."
        : "Document verified."
    );

  const approve = (exceptionReason) => {
    if (!window.confirm(`Approve ${employee.personalDetails?.name || "this employee"}?`)) return;
    save(
      () => send("approve", exceptionReason ? { exceptionReason } : {}),
      (data) => data.message || "Employee approved."
    );
  };

  const submitDecision = () => {
    const remarks = decision.remarks.trim();
    const { path, body, done } = DECISIONS[decision.type];
    if (decision.type === "EXCEPTION") approve(remarks);
    else save(() => send(path, body(remarks)), done);
  };

  const saveAnswer = async (key, answer) => {
    try {
      setError("");
      await send("checklist", { [key]: answer });
      setEmployee((current) => ({
        ...current,
        joiningChecklist: { ...current.joiningChecklist, [key]: answer },
      }));
    } catch (err) {
      setError(errorMessage(err, "Unable to save the joining kit checklist."));
    }
  };

  const answered = answeredCount(employee.joiningChecklist);
  const [statusText, tone] = STATUS[status] || [status, "gray"];
  const nextStep = missing.length
    ? `${verified} of ${required} documents verified. Still to verify: ${missing.join(", ")}.`
    : answered < CHECKLIST_SIZE
      ? `Next: joining checklist, ${answered} of ${CHECKLIST_SIZE} answered.`
      : "Everything is checked. This employee is ready for approval.";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold text-brand-700 dark:text-white">
            {employee.personalDetails?.name || "Unnamed employee"}
          </h2>
          <p className="mt-0.5 text-[13px] text-ink-600 dark:text-ink-300">
            {[
              employee.employeeId,
              employee.employmentDetails?.designation,
              companyName(employee.employmentDetails?.company),
              employee.employmentDetails?.clientSite,
              `joins ${formatDate(employee.personalDetails?.dateOfJoining || employee.employmentDetails?.joinedAt)}`,
            ].filter(Boolean).join(" · ")}
          </p>
        </div>
        <Pill tone={tone}>{statusText}</Pill>
      </div>

      <Notice>{error}</Notice>
      <Notice type="success">{success}</Notice>

      {status === "SUBMITTED" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-50 p-4 dark:bg-brand-950">
          <p className="text-sm text-brand-700 dark:text-brand-200">Start verification to check the documents one by one.</p>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => save(() => send("verify"), "Verification started.")}>
            Start verification
          </button>
        </div>
      )}
      {status === "CORRECTION_REQUIRED" && (
        <Notice type="warning">
          <p className="font-semibold">Waiting for Site HR to correct this</p>
          <p className="mt-1 whitespace-pre-line">{employee.correctionRemarks || "The rejected documents need to be uploaded again."}</p>
        </Notice>
      )}
      {status === "REJECTED" && (
        <Notice>
          <p className="font-semibold">Application rejected</p>
          <p className="mt-1 whitespace-pre-line">{employee.rejectionReason || "No reason recorded."}</p>
        </Notice>
      )}
      {status === "APPROVED" && (
        <Notice type="success">
          Approved on {formatDate(employee.approvalDate)}. Employee ID: {employee.employeeId || "not available"}
        </Notice>
      )}

      {hasChecklist && (
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            ["documents", `Documents (${verified} of ${required})`],
            ["checklist", `Joining checklist (${answered} of ${CHECKLIST_SIZE})`],
          ]}
        />
      )}
      {hasChecklist && tab === "checklist" ? (
        <JoiningChecklist answers={employee.joiningChecklist} onAnswer={saveAnswer} />
      ) : (
        <DocumentReview employee={employee} documents={documents} canReview={underReview} busy={busy} onDecide={decideDocument} onError={setError} />
      )}

      {["SUBMITTED", "UNDER_VERIFICATION", "REJECTED"].includes(status) && (
        <div className="border-t border-ink-100 pt-4 dark:border-ink-800">
          {decision ? (
            <>
              <label className="label" htmlFor="decision-remarks">{DECISIONS[decision.type].label}</label>
              <textarea
                id="decision-remarks"
                className="input"
                rows={4}
                autoFocus
                value={decision.remarks}
                onChange={(event) => setDecision({ ...decision, remarks: event.target.value })}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={DECISIONS[decision.type].danger ? "btn-danger" : "btn-primary"} disabled={busy || !decision.remarks.trim()} onClick={submitDecision}>
                  {DECISIONS[decision.type].button}
                </button>
                <button type="button" className="btn-outline" disabled={busy} onClick={() => setDecision(null)}>Cancel</button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-[200px] flex-1 text-[13px] text-ink-600 dark:text-ink-300">
                {underReview
                  ? rejected.length
                    ? `${rejected.length} rejected. Site HR can upload again only after you send the form back.`
                    : nextStep
                  : status === "REJECTED"
                    ? "Send it back to Site HR to open it again."
                    : "Start verification to send the form back."}
              </p>
              <div className="flex flex-wrap gap-2">
                {status !== "REJECTED" && (
                  <button type="button" className="btn-ghost !text-red-700 dark:!text-red-300" disabled={busy} onClick={() => setDecision({ type: "REJECT", remarks: "" })}>
                    Reject application
                  </button>
                )}
                {status !== "SUBMITTED" && (
                  <button type="button" className="btn-outline" disabled={busy} onClick={() => setDecision({ type: "CORRECT", remarks: status === "REJECTED" ? "" : rejectedText })}>
                    Send back
                  </button>
                )}
                {underReview && (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busy || (missing.length > 0 && !isSuperAdmin)}
                    title={missing.length > 0 && !isSuperAdmin ? `Verify first: ${missing.join(", ")}` : undefined}
                    onClick={() => (missing.length ? setDecision({ type: "EXCEPTION", remarks: "" }) : approve())}
                  >
                    Approve employee
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
