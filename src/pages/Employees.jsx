
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import PageHeader from "../components/ui/PageHeader";
import Notice from "../components/ui/Notice";
import Modal from "../components/ui/Modal";
import Icon from "../components/ui/Icon";
import api from "../api/axios";
import { companyName } from "../data/companies";
import { useAuth, ROLES } from "../context/AuthContext";
import Badge from "../components/ui/Badge";
import EmployeeDetails, {
  EDITABLE_STATUSES,
  formatDate,
} from "../components/employees/EmployeeDetails";
import {
  CorrectDetails,
  RecordExit,
  Transfer,
} from "../components/employees/EmploymentChanges";
import JoiningKitViewer from "../components/employees/JoiningKitViewer";

const STATUS_OPTIONS = [
  { value: "", label: "All joining statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "UNDER_VERIFICATION", label: "Under verification" },
  { value: "CORRECTION_REQUIRED", label: "Correction required" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];

const getName = (employee) =>
  employee.personalDetails?.name || "Unnamed employee";

const editLink = (employee) => `/employee-application?id=${employee._id}`;
const hasJoiningKit = (employee) =>
  employee.status === "APPROVED" && Boolean(employee.employeeId);
const isEditable = (employee) => EDITABLE_STATUSES.includes(employee.status);

const getStatusLabel = (status) =>
  STATUS_OPTIONS.find((option) => option.value === status)?.label ||
  status ||
  "Unknown";

export default function Employees() {
  const { user } = useAuth();

  const canManage = [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(user?.role);

  const [employees, setEmployees] = useState([]);
  const [search, setSearch] = useState("");
  const [searchParams] = useSearchParams();
  // Empty on the All Employees page, which also lists inactive employees.
  const urlStatus = searchParams.get("status") || "";
  const defaultActive = urlStatus ? "true" : "";

  const [status, setStatus] = useState(urlStatus);
  const [activeFilter, setActiveFilter] = useState(defaultActive);
  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState({
    totalEmployees: 0,
    totalPages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState("");

  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [kitEmployee, setKitEmployee] = useState(null);
  // The open dialog for an approved employee: { type, employee }
  const [change, setChange] = useState(null);
  const [success, setSuccess] = useState("");

  useEffect(() => {
    setStatus(urlStatus);
    setActiveFilter(defaultActive);
    setPage(1);
  }, [urlStatus, defaultActive]);

  const fetchEmployees = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = {
        page,
        limit: 10,
        search: search.trim() || undefined,
        status: status || undefined,
        isActive: activeFilter || undefined,
      };

      const response = await api.get("/employees", { params });
      const data = response.data;

      setEmployees(data.employees || []);
      setPagination({
        totalEmployees: data.totalEmployees || 0,
        totalPages: data.totalPages || 1,
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load employees. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, status, activeFilter]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  useEffect(() => {
    setPage(1);
  }, [search, status, activeFilter]);

  const handleViewEmployee = async (employeeId) => {
    try {
      setSelectedEmployee(null);
      setDetailsError("");
      setDetailsLoading(true);

      const response = await api.get(`/employees/${employeeId}`);
      setSelectedEmployee(response.data.employee);
    } catch (err) {
      setDetailsError(
        err.response?.data?.message ||
          "Unable to load employee details."
      );
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleToggleActive = async (employee) => {
    const employeeId = employee._id;
    const currentlyActive = employee.isActive;

    const confirmed = window.confirm(
      currentlyActive
        ? `Deactivate ${getName(employee)}?`
        : `Activate ${getName(employee)}?`
    );

    if (!confirmed) return;

    try {
      setActionLoading(employeeId);
      setError("");

      if (currentlyActive) {
        await api.patch(`/employees/${employeeId}/deactivate`);
      } else {
        await api.patch(`/employees/${employeeId}/activate`);
      }

      await fetchEmployees();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to update employee status."
      );
    } finally {
      setActionLoading("");
    }
  };

  const handleDeleteDraft = async (employee) => {
    const confirmed = window.confirm(
      `Delete the draft of ${getName(employee)}? Its details and uploaded documents are removed for good.`
    );

    if (!confirmed) return;

    try {
      setActionLoading(employee._id);
      setError("");
      await api.delete(`/employees/${employee._id}`);

      // The last one on this page: go back a page instead of showing it empty
      if (employees.length === 1 && page > 1) setPage(page - 1);
      else await fetchEmployees();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to delete the draft."
      );
    } finally {
      setActionLoading("");
    }
  };

  // The list holds only a few fields, so the full record is loaded first.
  const openChange = async (type, employee) => {
    try {
      setError("");
      setSuccess("");
      const response = await api.get(`/employees/${employee._id}`);
      setSelectedEmployee(null);
      setChange({ type, employee: response.data.employee });
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load employee details.");
    }
  };

  const ChangeDialog =
    change && { edit: CorrectDetails, transfer: Transfer, exit: RecordExit }[change.type];

  const changePage = (nextPage) => {
    if (nextPage >= 1 && nextPage <= pagination.totalPages) {
      setPage(nextPage);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={urlStatus ? "Employee Directory" : "All Employees"}
        subtitle="View and manage employee records and joining status."
      >
        <div className="card flex items-center gap-3 px-4 py-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-gradient text-white">
            <Icon name="users" />
          </span>
          <div>
            <p className="text-xs text-ink-500 dark:text-ink-300">Total employees</p>
            <p className="font-display text-xl font-bold leading-tight text-brand-700 dark:text-white">
              {pagination.totalEmployees}
            </p>
          </div>
        </div>
      </PageHeader>

      <div className="card p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div>
            <label className="label">Search employees</label>
            <input
              className="input w-full"
              placeholder="Name, employee ID, company or site..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div>
            <label className="label">Joining status</label>
            <select
              className="input w-full"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">Employment status</label>
            <select
              className="input w-full"
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value)}
            >
              <option value="true">Active employees</option>
              <option value="false">Inactive employees</option>
              <option value="">All employees</option>
            </select>
          </div>
        </div>
      </div>

      <Notice>{error}</Notice>
      <Notice type="success">{success}</Notice>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="table-head">
                <th className="px-2.5 py-4 2xl:px-4 font-medium">Employee</th>
                <th className="px-2.5 py-4 2xl:px-4 font-medium">Designation</th>
                <th className="px-2.5 py-4 2xl:px-4 font-medium">Company</th>
                <th className="px-2.5 py-4 2xl:px-4 font-medium">Site</th>
                <th className="px-2.5 py-4 2xl:px-4 font-medium">Joining date</th>
                <th className="px-2.5 py-4 2xl:px-4 font-medium">Joining status</th>
                <th className="px-2.5 py-4 2xl:px-4 font-medium">Account</th>
                <th className="sticky right-0 bg-[#0C007E] p-4 text-right font-medium dark:bg-brand-800">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-ink-500">
                    Loading employees...
                  </td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-ink-500">
                    No employees found.
                  </td>
                </tr>
              ) : (
                employees.map((employee) => {
                  const name = getName(employee);

                  return (
                    <tr
                      key={employee._id}
                      className="table-row"
                    >
                      <td className="px-2.5 py-4 2xl:px-4">
                        <p className="whitespace-nowrap font-medium text-ink-800 dark:text-ink-100">
                          {name}
                        </p>
                        <p className="mt-0.5 whitespace-nowrap text-xs text-ink-400">
                          {employee.employeeId || "ID not generated"}
                        </p>
                      </td>

                      <td className="px-2.5 py-4 2xl:px-4 text-ink-600 dark:text-ink-300">
                        {employee.employmentDetails?.designation || "—"}
                      </td>

                      <td className="px-2.5 py-4 2xl:px-4 text-ink-600 dark:text-ink-300">
                        {companyName(employee.employmentDetails?.company)}
                      </td>

                      <td className="px-2.5 py-4 2xl:px-4 text-ink-600 dark:text-ink-300">
                        {employee.employmentDetails?.clientSite || "—"}
                      </td>

                      <td className="px-2.5 py-4 2xl:px-4 text-ink-600 dark:text-ink-300">
                        {formatDate(
                          employee.personalDetails?.dateOfJoining ||
                            employee.employmentDetails?.joinedAt
                        )}
                      </td>

                      <td className="px-2.5 py-4 2xl:px-4">
                        <Badge status={getStatusLabel(employee.status)} />
                      </td>

                      <td className="px-2.5 py-4 2xl:px-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            employee.isActive
                              ? "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300"
                              : "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300"
                          }`}
                        >
                          {employee.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      {/* Stays in view when the table is wider than the screen */}
                      <td className="sticky right-0 border-l border-ink-100 bg-white px-2 py-3 2xl:px-3 dark:border-ink-800 dark:bg-ink-900">
                        <div className="grid justify-end gap-2 sm:grid-cols-[repeat(2,auto)] 2xl:flex">
                          <button
                            type="button"
                            className="btn-outline !px-3 !py-1.5 text-xs"
                            aria-label={`View ${name}`}
                            onClick={() => handleViewEmployee(employee._id)}
                          >
                            <Icon name="eye" className="h-4 w-4" />
                            View
                          </button>

                          {isEditable(employee) && (
                            <Link
                              to={editLink(employee)}
                              className="btn-primary !px-3 !py-1.5 text-xs"
                              aria-label={`Edit ${name}`}
                            >
                              <Icon name="edit" className="h-4 w-4" />
                              Edit
                            </Link>
                          )}

                          {canManage && employee.status === "APPROVED" && (
                            <button
                              type="button"
                              className="btn-primary !px-3 !py-1.5 text-xs"
                              aria-label={`Edit ${name}`}
                              onClick={() => openChange("edit", employee)}
                            >
                              <Icon name="edit" className="h-4 w-4" />
                              Edit
                            </button>
                          )}

                          {(hasJoiningKit(employee) || !urlStatus) && (
                            <button
                              type="button"
                              className="btn-outline !px-3 !py-1.5 text-xs"
                              aria-label={`Joining kit PDF of ${name}`}
                              title={
                                hasJoiningKit(employee)
                                  ? "View or download the joining kit"
                                  : "Available after the employee is approved"
                              }
                              disabled={!hasJoiningKit(employee)}
                              onClick={() => setKitEmployee(employee)}
                            >
                              <Icon name="file" className="h-4 w-4" />
                              PDF
                            </button>
                          )}

                          {employee.status === "DRAFT" && (
                            <button
                              type="button"
                              className="btn-ghost !px-3 !py-1.5 text-xs text-red-600 disabled:opacity-50 dark:text-red-400"
                              aria-label={`Delete draft of ${name}`}
                              disabled={actionLoading === employee._id}
                              onClick={() => handleDeleteDraft(employee)}
                            >
                              Delete
                            </button>
                          )}

                          {canManage && (
                            <button
                              type="button"
                              disabled={actionLoading === employee._id}
                              onClick={() => handleToggleActive(employee)}
                              className={`btn-ghost !px-3 !py-1.5 text-xs ${
                                employee.isActive
                                  ? "text-red-600 dark:text-red-400"
                                  : "text-green-600"
                              } disabled:opacity-50`}
                            >
                              {actionLoading === employee._id
                                ? "Please wait..."
                                : employee.isActive
                                  ? "Deactivate"
                                  : "Activate"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 px-4 py-3 dark:border-ink-800">
          <p className="text-xs text-ink-500 dark:text-ink-400">
            Showing {employees.length} of {pagination.totalEmployees} employees
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-outline !px-3 !py-1.5 text-xs"
              disabled={page <= 1 || loading}
              onClick={() => changePage(page - 1)}
            >
              Previous
            </button>

            <span className="text-xs text-ink-500 dark:text-ink-400">
              Page {page} of {pagination.totalPages}
            </span>

            <button
              type="button"
              className="btn-outline !px-3 !py-1.5 text-xs"
              disabled={page >= pagination.totalPages || loading}
              onClick={() => changePage(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {(detailsLoading || detailsError || selectedEmployee) && (
        <Modal
          open
          wide
          title="Employee Details"
          subtitle={selectedEmployee ? getStatusLabel(selectedEmployee.status) : ""}
          footer={
            selectedEmployee && (
              <>
                {hasJoiningKit(selectedEmployee) && (
                  <button
                    type="button"
                    className="btn-primary mr-auto"
                    onClick={() => {
                      setKitEmployee(selectedEmployee);
                      setSelectedEmployee(null);
                    }}
                  >
                    <Icon name="file" className="h-4 w-4" />
                    Joining kit PDF
                  </button>
                )}
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setSelectedEmployee(null)}
                >
                  Close
                </button>
                {canManage && selectedEmployee.status === "APPROVED" && (
                  <>
                    {selectedEmployee.isActive && (
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={() => openChange("transfer", selectedEmployee)}
                      >
                        <Icon name="swap" className="h-4 w-4" />
                        Transfer
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-outline !text-red-600 dark:!text-red-400"
                      onClick={() => openChange("exit", selectedEmployee)}
                    >
                      <Icon name="exit" className="h-4 w-4" />
                      Record exit
                    </button>
                  </>
                )}
                {isEditable(selectedEmployee) && (
                  <Link to={editLink(selectedEmployee)} className="btn-primary">
                    <Icon name="edit" className="h-4 w-4" />
                    Edit details
                  </Link>
                )}
              </>
            )
          }
          onClose={() => {
            if (!detailsLoading) {
              setSelectedEmployee(null);
              setDetailsError("");
            }
          }}
        >
            {detailsLoading ? (
              <p className="py-10 text-center text-sm text-ink-500">
                Loading employee details...
              </p>
            ) : detailsError ? (
              <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
                {detailsError}
              </p>
            ) : selectedEmployee ? (
              <EmployeeDetails employee={selectedEmployee} />
            ) : null}
        </Modal>
      )}

      {ChangeDialog && (
        <ChangeDialog
          employee={change.employee}
          onClose={() => setChange(null)}
          onDone={(message) => {
            setChange(null);
            setSuccess(message);
            fetchEmployees();
          }}
        />
      )}

      {kitEmployee && (
        <JoiningKitViewer
          employee={kitEmployee}
          onClose={() => setKitEmployee(null)}
        />
      )}
    </div>
  );
}
