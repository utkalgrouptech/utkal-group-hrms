
import { useCallback, useEffect, useState } from "react";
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

  const [loading, setLoading] = useState(true);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [rejectingDocument, setRejectingDocument] = useState(null);
  const [rejectionRemarks, setRejectionRemarks] = useState("");

  const loadEmployees = useCallback(async () => {
    try {
      setError("");
      setLoading(true);

      const response = await api.get("/employees", {
        params: {
          page: 1,
          limit: 1000,
        },
      });

      const employeeList = response.data.employees || [];

      setEmployees(employeeList);

      if (selectedEmployee?._id) {
        const updatedEmployee = employeeList.find(
          (employee) =>
            String(employee._id) === String(selectedEmployee._id)
        );

        if (updatedEmployee) {
          setSelectedEmployee(updatedEmployee);
        }
      }
    } catch (err) {
      console.error("Employee verification list error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load employee applications."
      );
    } finally {
      setLoading(false);
    }
  }, [selectedEmployee?._id]);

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
    setSuccess("");
    setError("");

    await loadDocuments(employee._id);
  };

  const refreshCurrentEmployee = async () => {
    await loadEmployees();

    if (selectedEmployee?._id) {
      await loadDocuments(selectedEmployee._id);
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

      if (status === "REJECTED") {
        try {
          await api.patch(
            `/employees/${selectedEmployee._id}/request-correction`,
            {
              remarks: `${documentLabel(document, selectedEmployee.educationDetails)}: ${remarks}`,
            }
          );

          setSuccess(
            "Document rejected. Employee application sent back for correction."
          );
        } catch (correctionError) {
          console.error(
            "Correction request error:",
            correctionError
          );

          setSuccess(
            "Document rejected, but the employee application could not be moved to correction. Please refresh and check its status."
          );
        }
      } else {
        setSuccess("Document verified successfully.");
      }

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

  const filteredEmployees = employees.filter((employee) => {
    const employeeName =
      employee.personalDetails?.name || "";

    const employeeCode = employee.employeeId || "";

    const company =
      companyName(employee.employmentDetails?.company);

    const site =
      employee.employmentDetails?.clientSite || "";

    const matchesSearch = [
      employeeName,
      employeeCode,
      company,
      site,
    ]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase());

    const matchesStatus =
      statusFilter === "ALL" || employee.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const pendingCount = employees.filter(
    (employee) => employee.status === "SUBMITTED"
  ).length;

  const verificationCount = employees.filter(
    (employee) => employee.status === "UNDER_VERIFICATION"
  ).length;

  const correctionCount = employees.filter(
    (employee) => employee.status === "CORRECTION_REQUIRED"
  ).length;

  const approvedCount = employees.filter(
    (employee) => employee.status === "APPROVED"
  ).length;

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
        <StatCard label="Submitted Applications" value={pendingCount} icon="send" />
        <StatCard label="Under Verification" value={verificationCount} icon="clipboard-check" accent="orange" />
        <StatCard label="Correction Required" value={correctionCount} icon="alert" accent="red" />
        <StatCard label="Approved Employees" value={approvedCount} icon="check" accent="green" />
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
            </select>
          </div>

          <div className="max-h-[650px] divide-y divide-ink-100 overflow-y-auto dark:divide-ink-800">
            {filteredEmployees.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-ink-600 dark:text-ink-300">
                  No applications found.
                </p>

                <p className="mt-1 text-xs text-ink-400">
                  Submitted applications will appear here.
                </p>
              </div>
            ) : (
              filteredEmployees.map((employee) => {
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

                  <p className="mt-1">
                    {selectedEmployee.correctionRemarks ||
                      "The Site HR needs to correct the rejected documents and resubmit the application."}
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
