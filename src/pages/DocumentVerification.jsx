
import { useCallback, useEffect, useRef, useState } from "react";
import PageHeader from "../components/ui/PageHeader";
import Notice from "../components/ui/Notice";
import StatCard from "../components/ui/StatCard";
import JoiningChecklist from "../components/employees/JoiningChecklist";
import { documentLabel } from "../utils/documentLabel";
import api from "../api/axios";
import { companyName } from "../data/companies";
import {
  REQUIRED_EMPLOYEE_DOCUMENTS,
  getMissingRequiredDocuments,
} from "../../server/src/config/requiredDocuments.js";
import { useAuth, ROLES } from "../context/AuthContext";

const PAGE_SIZE = 50;

const STATUS_STYLES = {
  SUBMITTED: "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300",
  UNDER_VERIFICATION:
    "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  CORRECTION_REQUIRED:
    "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
  APPROVED:
    "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300",
  VERIFIED:
    "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300",
  REJECTED:
    "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
  UPLOADED:
    "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300",
};

const formatStatus = (status) =>
  String(status || "UNKNOWN").replaceAll("_", " ");

const formatDate = (date) => {
  if (!date) return "—";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${
        STATUS_STYLES[status] ||
        "bg-ink-100 text-ink-600 dark:bg-ink-800 dark:text-ink-300"
      }`}
    >
      {formatStatus(status)}
    </span>
  );
}

export default function DocumentVerification() {
  const { user } = useAuth();

  const isAuthorized = [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
  ].includes(user?.role);

  const [employees, setEmployees] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [documents, setDocuments] = useState([]);

  const [counts, setCounts] = useState({});
  const [page, setPage] = useState(1);
  const [totalFound, setTotalFound] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const latestList = useRef(0);

  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [searchText, setSearchText] = useState(""); // search, once typing pauses
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [rejectingDocument, setRejectingDocument] = useState(null);
  const [rejectionRemarks, setRejectionRemarks] = useState("");

  // The open form that sends back or rejects the whole application
  const [decision, setDecision] = useState(null); // { type, remarks }

  // The server searches and filters, so no application is left out however
  // many there are. `append` adds the next page to the list.
  const loadEmployees = useCallback(
    async (nextPage = 1, append = false) => {
      const request = ++latestList.current;

      try {
        setError("");
        setListLoading(true);

        const [list, stats] = await Promise.all([
          api.get("/employees", {
            params: {
              page: nextPage,
              limit: PAGE_SIZE,
              search: searchText || undefined,
              status: statusFilter === "ALL" ? undefined : statusFilter,
            },
          }),
          api.get("/employees/verification-stats"),
        ]);

        // Ignore a slow reply for a search the user has already changed
        if (request !== latestList.current) return;

        const found = list.data.employees || [];
        setEmployees((previous) => {
          if (!append) return found;
          const shown = new Set(previous.map((employee) => employee._id));
          return [...previous, ...found.filter((employee) => !shown.has(employee._id))];
        });
        setPage(nextPage);
        setTotalFound(list.data.totalEmployees || 0);
        setHasMore(nextPage < (list.data.totalPages || 1));
        setCounts(stats.data.byStatus);
      } catch (err) {
        if (request !== latestList.current) return;
        console.error("Employee verification list error:", err);

        setError(
          err.response?.data?.message ||
            "Unable to load employee applications."
        );
      } finally {
        if (request === latestList.current) {
          setListLoading(false);
          setLoading(false);
        }
      }
    },
    [searchText, statusFilter]
  );

  const loadDocuments = useCallback(async (employeeId) => {
    if (!employeeId) return;

    try {
      setDocumentsLoading(true);
      setError("");

      const response = await api.get(
        `/employees/${employeeId}/documents`
      );

      setDocuments(response.data.documents || []);
    } catch (err) {
      console.error("Document loading error:", err);

      setDocuments([]);
      setError(
        err.response?.data?.message ||
          "Unable to load employee documents."
      );
    } finally {
      setDocumentsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setSearchText(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (isAuthorized) {
      loadEmployees();
    } else {
      setLoading(false);
    }
  }, [isAuthorized, loadEmployees]);

  const selectEmployee = async (employee) => {
    setSelectedEmployee(employee);
    setDocuments([]);
    setRejectingDocument(null);
    setRejectionRemarks("");
    setDecision(null);
    setSuccess("");
    setError("");

    await loadDocuments(employee._id);
  };

  const refreshCurrentEmployee = async () => {
    await loadEmployees();

    // Loaded on its own, because it may no longer match the search
    if (selectedEmployee?._id) {
      const employeeId = selectedEmployee._id;
      const [response] = await Promise.all([
        api.get(`/employees/${employeeId}`),
        loadDocuments(employeeId),
      ]);
      setSelectedEmployee((current) =>
        current?._id === employeeId ? response.data.employee : current
      );
    }
  };

  const startVerification = async () => {
    if (!selectedEmployee?._id) return;

    try {
      setActionLoading(true);
      setError("");
      setSuccess("");

      await api.patch(
        `/employees/${selectedEmployee._id}/verify`
      );

      setSuccess("Employee application moved to verification.");

      await refreshCurrentEmployee();
    } catch (err) {
      console.error("Start verification error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to start employee verification."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const updateDocumentStatus = async (
    document,
    status,
    remarks = ""
  ) => {
    if (!selectedEmployee?._id || !document?._id) return;

    try {
      setActionLoading(true);
      setError("");
      setSuccess("");

      await api.patch(
        `/employees/${selectedEmployee._id}/documents/${document._id}/status`,
        {
          status,
          remarks,
        }
      );

      setSuccess(
        status === "REJECTED"
          ? "Document rejected. When you have checked everything, use Send Back for Correction."
          : "Document verified successfully."
      );

      setRejectingDocument(null);
      setRejectionRemarks("");

      await refreshCurrentEmployee();
    } catch (err) {
      console.error("Document status update error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to update document status."
      );
    } finally {
      setActionLoading(false);
    }
  };

  // Rejected documents that have no newer copy, as the remarks for Site HR.
  const rejectedDocuments = documents.filter(
    (document) =>
      document.status === "REJECTED" &&
      !documents.some(
        (other) =>
          other._id !== document._id &&
          other.documentName === document.documentName &&
          ["UPLOADED", "VERIFIED"].includes(other.status)
      )
  );
  const rejectionSummary = rejectedDocuments
    .map(
      (document) =>
        `${documentLabel(document, selectedEmployee?.educationDetails)}: ${document.remarks}`
    )
    .join("\n");

  const submitDecision = async () => {
    const remarks = decision.remarks.trim();
    const rejecting = decision.type === "REJECT";

    try {
      setActionLoading(true);
      setError("");
      setSuccess("");

      await api.patch(
        `/employees/${selectedEmployee._id}/${rejecting ? "reject" : "request-correction"}`,
        rejecting ? { rejectionReason: remarks } : { remarks }
      );

      setDecision(null);
      setSuccess(
        rejecting
          ? "Application rejected."
          : "Application sent back to Site HR for correction."
      );
      await refreshCurrentEmployee();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to update the application."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const saveChecklistAnswer = async (key, answer) => {
    const employeeId = selectedEmployee._id;
    const withAnswer = (employee) =>
      employee?._id === employeeId
        ? {
            ...employee,
            joiningChecklist: { ...employee.joiningChecklist, [key]: answer },
          }
        : employee;

    try {
      setError("");
      await api.patch(`/employees/${employeeId}/checklist`, { [key]: answer });
      setEmployees((list) => list.map(withAnswer));
      setSelectedEmployee(withAnswer);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to save the joining kit checklist."
      );
    }
  };

  const handleReject = async () => {
    if (!rejectionRemarks.trim()) {
      setError("Please enter rejection remarks.");
      return;
    }

    await updateDocumentStatus(
      rejectingDocument,
      "REJECTED",
      rejectionRemarks.trim()
    );
  };

  // Approval is allowed only after every required document is VERIFIED.
  // SUPER_ADMIN may approve incomplete documents only with an exception reason.
  // Rejected copies that were replaced, and optional documents, do not block it.
  const requiredCount = REQUIRED_EMPLOYEE_DOCUMENTS.length;
  const unverifiedDocuments = getMissingRequiredDocuments(
    { uploadedDocuments: documents },
    ["VERIFIED"]
  );
  const verifiedCount = requiredCount - unverifiedDocuments.length;
  const allRequiredDocumentsVerified = unverifiedDocuments.length === 0;

  const handleApprove = async () => {
    if (!selectedEmployee?._id) return;

    const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
    let exceptionReason = "";

    if (!allRequiredDocumentsVerified && !isSuperAdmin) {
      setError(`Verify these documents before approval: ${unverifiedDocuments.join(", ")}.`);
      return;
    }

    if (!allRequiredDocumentsVerified && isSuperAdmin) {
      const reason = window.prompt(
        "Some required documents are incomplete. Enter the exception reason:"
      );

      if (!reason || !reason.trim()) {
        setError("An exception reason is required for SUPER_ADMIN approval.");
        return;
      }

      exceptionReason = reason.trim();
    }

    const confirmed = window.confirm(
      `Are you sure you want to approve ${selectedEmployee.personalDetails?.name || "this employee"}?`
    );

    if (!confirmed) return;

    try {
      setActionLoading(true);
      setError("");
      setSuccess("");

      const response = await api.patch(
        `/employees/${selectedEmployee._id}/approve`,
        exceptionReason ? { exceptionReason } : {}
      );

      const employeeCode =
        response.data?.employee?.employeeId ||
        response.data?.employeeId ||
        "Please refresh to view the generated ID.";

      setSuccess(
        `${response.data?.message || "Employee approved successfully."} Employee ID: ${employeeCode}`
      );

      await refreshCurrentEmployee();
    } catch (err) {
      console.error("Employee approval error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to approve employee. Please check the documents and try again."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const openDocument = async (document, download = false) => {
    if (!selectedEmployee?._id || !document?._id) return;

    try {
      setError("");

      const response = await api.get(
        `/employees/${selectedEmployee._id}/documents/${document._id}/download`,
        {
          responseType: "blob",
        }
      );

      const contentType =
        response.headers["content-type"] ||
        "application/octet-stream";

      const blob = new Blob([response.data], {
        type: contentType,
      });

      const url = window.URL.createObjectURL(blob);

      if (download) {
        const link = window.document.createElement("a");

        link.href = url;
        link.download =
          document.fileName || document.documentName || "employee-document";

        window.document.body.appendChild(link);
        link.click();
        link.remove();

        window.setTimeout(() => {
          window.URL.revokeObjectURL(url);
        }, 1000);
      } else {
        // With "noopener" the browser always returns null, as if it was blocked.
        const previewWindow = window.open(url, "_blank");

        if (!previewWindow) {
          window.URL.revokeObjectURL(url);
          setError(
            "Document preview was blocked by your browser. Please allow pop-ups or use Download."
          );
          return;
        }
        previewWindow.opener = null;

        window.setTimeout(() => {
          window.URL.revokeObjectURL(url);
        }, 60000);
      }
    } catch (err) {
      console.error("Document open error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to open or download this document."
      );
    }
  };

  if (!isAuthorized) {
    return (
      <div className="card p-8 text-center">
        <h2 className="text-lg font-semibold text-red-600 dark:text-red-400">
          Access Denied
        </h2>

        <p className="mt-2 text-sm text-ink-500 dark:text-ink-400">
          Only HQ HR (ADMIN) and SUPER_ADMIN can access document verification.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />

          <p className="mt-3 text-sm text-ink-500 dark:text-ink-400">
            Loading verification applications...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Document Verification"
        subtitle="Review employee joining documents and verify applications."
      >
        <button
          type="button"
          onClick={refreshCurrentEmployee}
          disabled={actionLoading || documentsLoading}
          className="btn-outline"
        >
          Refresh
        </button>
      </PageHeader>

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Submitted Applications" value={counts.SUBMITTED ?? 0} icon="send" />
        <StatCard label="Under Verification" value={counts.UNDER_VERIFICATION ?? 0} icon="clipboard-check" accent="orange" />
        <StatCard label="Correction Required" value={counts.CORRECTION_REQUIRED ?? 0} icon="alert" accent="red" />
        <StatCard label="Approved Employees" value={counts.APPROVED ?? 0} icon="check" accent="green" />
      </div>

      {/* Messages */}
      <Notice>{error}</Notice>

      <Notice type="success">{success}</Notice>

      {/* Main Content */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Employee List */}
        <div className="card overflow-hidden xl:col-span-5">
          <div className="border-b border-ink-100 p-4 dark:border-ink-800">
            <h2 className="card-title">
              Employee Applications
            </h2>

            <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
              Select an application to review documents.
            </p>

            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search employee, code, company or site..."
              className="input mt-4"
            />

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="input mt-3"
            >
              <option value="ALL">All Applications</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="UNDER_VERIFICATION">
                Under Verification
              </option>
              <option value="CORRECTION_REQUIRED">
                Correction Required
              </option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </select>

            <p className="mt-3 text-xs text-ink-500 dark:text-ink-400" role="status">
              {listLoading
                ? "Loading..."
                : `Showing ${employees.length} of ${totalFound}`}
            </p>
          </div>

          <div className="max-h-[650px] divide-y divide-ink-100 overflow-y-auto dark:divide-ink-800">
            {employees.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-ink-600 dark:text-ink-300">
                  No applications found.
                </p>

                <p className="mt-1 text-xs text-ink-400">
                  Submitted applications will appear here.
                </p>
              </div>
            ) : (
              employees.map((employee) => {
                const active =
                  selectedEmployee?._id === employee._id;

                return (
                  <button
                    key={employee._id}
                    type="button"
                    onClick={() => selectEmployee(employee)}
                    className={`w-full p-4 text-left transition hover:bg-ink-50 dark:hover:bg-ink-800/60 ${
                      active
                        ? "bg-brand-50 shadow-[inset_4px_0_0_#F57D20] dark:bg-ink-800"
                        : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink-900 dark:text-white">
                          {employee.personalDetails?.name ||
                            "Unnamed Employee"}
                        </p>

                        <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
                          {employee.employeeId || "Employee ID pending"}
                        </p>
                      </div>

                      <StatusBadge status={employee.status} />
                    </div>

                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500 dark:text-ink-400">
                      <span>
                        {companyName(employee.employmentDetails?.company)}
                      </span>

                      <span>
                        {employee.employmentDetails?.clientSite || "—"}
                      </span>
                    </div>
                  </button>
                );
              })
            )}

            {hasMore && (
              <div className="p-4 text-center">
                <button
                  type="button"
                  className="btn-outline !text-xs"
                  disabled={listLoading}
                  onClick={() => loadEmployees(page + 1, true)}
                >
                  {listLoading ? "Loading..." : "Show more"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Document Review Panel */}
        <div className="card min-w-0 p-5 xl:col-span-7">
          {!selectedEmployee ? (
            <div className="flex min-h-[350px] flex-col items-center justify-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-gradient text-white">
                <svg
                  width="28"
                  height="28"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <path d="M14 2v6h6" />
                  <path d="M8 13h8M8 17h8" />
                </svg>
              </div>

              <h3 className="mt-4 font-semibold text-ink-900 dark:text-white">
                Select an Employee
              </h3>

              <p className="mt-1 max-w-xs text-sm text-ink-500 dark:text-ink-400">
                Choose an employee application from the list to review uploaded documents.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Employee Details */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-100 pb-4 dark:border-ink-800">
                <div>
                  <h2 className="text-lg font-semibold text-ink-900 dark:text-white">
                    {selectedEmployee.personalDetails?.name ||
                      "Unnamed Employee"}
                  </h2>

                  <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
                    {selectedEmployee.employeeId || "Employee ID pending"}
                  </p>

                  <p className="mt-2 text-xs text-ink-500 dark:text-ink-400">
                    {companyName(selectedEmployee.employmentDetails?.company)}
                    {" · "}
                    {selectedEmployee.employmentDetails?.clientSite || "—"}
                  </p>
                </div>

                <StatusBadge status={selectedEmployee.status} />
              </div>

              {/* Start Verification */}
              {selectedEmployee.status === "SUBMITTED" && (
                <div className="rounded-lg border border-brand-200 bg-brand-50 p-4 dark:border-brand-900 dark:bg-brand-950/30">
                  <p className="text-sm font-medium text-brand-800 dark:text-brand-300">
                    This application is waiting for HQ verification.
                  </p>

                  <p className="mt-1 text-xs text-brand-700 dark:text-brand-400">
                    Start verification before reviewing individual documents.
                  </p>

                  <button
                    type="button"
                    onClick={startVerification}
                    disabled={actionLoading}
                    className="mt-3 rounded-lg bg-brand-600 dark:bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                  >
                    {actionLoading
                      ? "Please wait..."
                      : "Start Verification"}
                  </button>
                </div>
              )}

              {selectedEmployee.status === "CORRECTION_REQUIRED" && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                  <p className="font-semibold">
                    Correction Required
                  </p>

                  <p className="mt-1 whitespace-pre-line">
                    {selectedEmployee.correctionRemarks ||
                      "The Site HR needs to correct the rejected documents and resubmit the application."}
                  </p>
                </div>
              )}

              {selectedEmployee.status === "REJECTED" && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                  <p className="font-semibold">Application Rejected</p>
                  <p className="mt-1 whitespace-pre-line">
                    {selectedEmployee.rejectionReason || "No reason recorded."}
                  </p>
                </div>
              )}

              {/* Documents */}
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="card-title">
                    Uploaded Documents
                  </h3>

                  <span className="text-xs text-ink-400">
                    {documents.length} Documents
                  </span>
                </div>

                {documentsLoading ? (
                  <div className="py-10 text-center text-sm text-ink-500">
                    Loading documents...
                  </div>
                ) : documents.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-ink-200 p-8 text-center dark:border-ink-700">
                    <p className="text-sm text-ink-500 dark:text-ink-400">
                      No documents uploaded for this employee.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {documents.map((document) => (
                      <div
                        key={document._id}
                        className="rounded-xl border border-ink-200 p-4 dark:border-ink-700"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold text-ink-900 dark:text-white">
                              {documentLabel(document, selectedEmployee.educationDetails)}
                            </p>

                            <p className="mt-1 break-all text-xs text-ink-400">
                              {document.fileName || "Document file"}
                            </p>

                            <p className="mt-1 text-xs text-ink-400">
                              Uploaded: {formatDate(document.uploadedAt)}
                            </p>
                          </div>

                          <StatusBadge status={document.status} />
                        </div>

                        {document.remarks && (
                          <div className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
                            <strong>Remarks:</strong> {document.remarks}
                          </div>
                        )}

                        <div className="mt-4 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => openDocument(document, false)}
                            className="btn-outline !px-3 !text-xs"
                          >
                            Preview
                          </button>

                          <button
                            type="button"
                            onClick={() => openDocument(document, true)}
                            className="btn-outline !px-3 !text-xs"
                          >
                            Download
                          </button>

                          {document.status === "UPLOADED" &&
                            selectedEmployee.status ===
                              "UNDER_VERIFICATION" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDocumentStatus(
                                      document,
                                      "VERIFIED"
                                    )
                                  }
                                  disabled={actionLoading}
                                  className="btn bg-green-700 !px-3 !text-xs text-white hover:bg-green-800"
                                >
                                  Verify
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectingDocument(document);
                                    setRejectionRemarks("");
                                    setError("");
                                  }}
                                  disabled={actionLoading}
                                  className="btn-danger !px-3 !text-xs"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                        </div>

                        {/* Rejection Form */}
                        {rejectingDocument?._id === document._id && (
                          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/20">
                            <label className="block text-sm font-semibold text-red-800 dark:text-red-300">
                              Rejection Remarks *
                            </label>

                            <textarea
                              value={rejectionRemarks}
                              onChange={(event) =>
                                setRejectionRemarks(event.target.value)
                              }
                              rows={3}
                              placeholder="Explain what is incorrect or missing in this document..."
                              className="mt-2 w-full rounded-lg border border-red-200 bg-white p-3 text-sm text-ink-800 outline-none focus:border-red-500 dark:border-red-900 dark:bg-ink-900 dark:text-white"
                            />

                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={handleReject}
                                disabled={
                                  actionLoading ||
                                  !rejectionRemarks.trim()
                                }
                                className="btn-danger !px-4 !text-xs"
                              >
                                {actionLoading
                                  ? "Submitting..."
                                  : "Confirm Rejection"}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingDocument(null);
                                  setRejectionRemarks("");
                                }}
                                disabled={actionLoading}
                                className="btn-outline !text-xs"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {["UNDER_VERIFICATION", "APPROVED"].includes(
                selectedEmployee.status
              ) && (
                <JoiningChecklist
                  answers={selectedEmployee.joiningChecklist}
                  onAnswer={saveChecklistAnswer}
                />
              )}

              {["SUBMITTED", "UNDER_VERIFICATION", "REJECTED"].includes(
                selectedEmployee.status
              ) && (
                <div
                  className={`rounded-lg border p-4 ${
                    rejectedDocuments.length > 0 && selectedEmployee.status !== "REJECTED"
                      ? "border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30"
                      : "border-ink-200 dark:border-ink-700"
                  }`}
                >
                  <h3 className="card-title">
                    {selectedEmployee.status === "REJECTED"
                      ? "Reopen Application"
                      : "Something Wrong?"}
                  </h3>
                  <p className="mt-1 text-xs text-ink-600 dark:text-ink-300">
                    {selectedEmployee.status === "REJECTED"
                      ? "Send it back to Site HR, who can correct and submit it again."
                      : selectedEmployee.status === "SUBMITTED"
                        ? "Start verification to send the form back, or reject the application."
                        : rejectedDocuments.length > 0
                          ? `${rejectedDocuments.length} rejected document(s). Site HR can upload them again only after you send the application back.`
                          : "Send the form back if any detail or document is wrong, or reject the application."}
                  </p>

                  {decision ? (
                    <div className="mt-3">
                      <label className="label" htmlFor="decision-remarks">
                        {decision.type === "REJECT"
                          ? "Reason for rejecting the application *"
                          : "What should Site HR correct? *"}
                      </label>
                      <textarea
                        id="decision-remarks"
                        className="input"
                        rows={4}
                        value={decision.remarks}
                        onChange={(event) =>
                          setDecision({ ...decision, remarks: event.target.value })
                        }
                      />
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={`${decision.type === "REJECT" ? "btn-danger" : "btn-primary"} !text-xs`}
                          disabled={actionLoading || !decision.remarks.trim()}
                          onClick={submitDecision}
                        >
                          {actionLoading
                            ? "Please wait..."
                            : decision.type === "REJECT"
                              ? "Confirm Rejection of Application"
                              : "Send Back"}
                        </button>
                        <button
                          type="button"
                          className="btn-outline !text-xs"
                          disabled={actionLoading}
                          onClick={() => setDecision(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {selectedEmployee.status !== "SUBMITTED" && (
                        <button
                          type="button"
                          className="btn-outline !text-xs"
                          disabled={actionLoading || documentsLoading}
                          onClick={() =>
                            setDecision({
                              type: "CORRECT",
                              remarks:
                                selectedEmployee.status === "REJECTED"
                                  ? ""
                                  : rejectionSummary,
                            })
                          }
                        >
                          Send Back for Correction
                        </button>
                      )}
                      {selectedEmployee.status !== "REJECTED" && (
                        <button
                          type="button"
                          className="btn-danger !text-xs"
                          disabled={actionLoading}
                          onClick={() => setDecision({ type: "REJECT", remarks: "" })}
                        >
                          Reject Application
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {selectedEmployee.status === "UNDER_VERIFICATION" && (
                <div className="rounded-lg border border-green-200 bg-green-50 p-4 dark:border-green-900 dark:bg-green-950/30">
                  <h3 className="text-sm font-semibold text-green-800 dark:text-green-300">
                    Final Employee Approval
                  </h3>

                  <p className="mt-1 text-xs text-green-700 dark:text-green-400">
                    {allRequiredDocumentsVerified
                      ? `All ${requiredCount} required documents are verified. This employee is ready for approval.`
                      : user?.role === ROLES.SUPER_ADMIN
                        ? `Currently ${verifiedCount} of ${requiredCount} required documents are verified. SUPER_ADMIN can proceed only by entering an exception reason.`
                        : `Currently ${verifiedCount} of ${requiredCount} required documents are verified. Still to verify: ${unverifiedDocuments.join(", ")}.`}
                  </p>

                  {(allRequiredDocumentsVerified || user?.role === ROLES.SUPER_ADMIN) && (
                    <button
                      type="button"
                      onClick={handleApprove}
                      disabled={actionLoading || documentsLoading}
                      className="mt-3 rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {actionLoading ? "Approving..." : "Approve Employee"}
                    </button>
                  )}
                </div>
              )}

              {selectedEmployee.status === "APPROVED" && (
                <div className="rounded-lg border border-green-200 bg-green-50 p-4 dark:border-green-900 dark:bg-green-950/30">
                  <p className="text-sm font-semibold text-green-800 dark:text-green-300">
                    Employee Approved Successfully
                  </p>
                  <p className="mt-1 text-sm text-green-700 dark:text-green-400">
                    Employee ID: {selectedEmployee.employeeId || "Not available"}
                  </p>
                  <p className="mt-1 text-xs text-green-700 dark:text-green-400">
                    Approval Date: {formatDate(selectedEmployee.approvalDate)}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
