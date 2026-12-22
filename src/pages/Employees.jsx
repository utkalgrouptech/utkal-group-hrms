
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api/axios";
import { useAuth, ROLES } from "../context/AuthContext";
import Badge from "../components/ui/Badge";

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

const formatDate = (date) => {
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

const getStatusLabel = (status) =>
  STATUS_OPTIONS.find((option) => option.value === status)?.label ||
  status ||
  "Unknown";

function DetailItem({ label, value }) {
  return (
    <div className="rounded-lg border border-ink-100 p-3 dark:border-ink-800">
      <p className="text-xs text-ink-400">{label}</p>
      <p className="mt-1 break-words text-sm font-medium text-ink-800 dark:text-ink-100">
        {value || "—"}
      </p>
    </div>
  );
}

export default function Employees() {
  const { user } = useAuth();

  const isSiteHR = user?.role === ROLES.HR;
  const canManage = [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(user?.role);

  const [employees, setEmployees] = useState([]);
  const [search, setSearch] = useState("");
 const [searchParams] = useSearchParams();

const urlStatus = searchParams.get("status") || "";

const [status, setStatus] = useState(urlStatus);
  const [activeFilter, setActiveFilter] = useState("true");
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
     
  useEffect(() => {
  setStatus(urlStatus);
  setPage(1);
}, [urlStatus]);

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

  const changePage = (nextPage) => {
    if (nextPage >= 1 && nextPage <= pagination.totalPages) {
      setPage(nextPage);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink-900 dark:text-white">
            Employee Directory
          </h2>
          <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">
            View and manage employee records and joining status.
          </p>
        </div>

        <div className="rounded-xl border border-ink-100 bg-white px-4 py-2 dark:border-ink-800 dark:bg-ink-900">
          <p className="text-xs text-ink-500 dark:text-ink-400">
            Total employees
          </p>
          <p className="text-xl font-semibold text-ink-900 dark:text-white">
            {pagination.totalEmployees}
          </p>
        </div>
      </div>

      <div className="card p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div>
            <label className="label">Search employees</label>
            <input
              className="input w-full"
              placeholder="Name or employee ID..."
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

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-ink-100 bg-ink-50/70 text-left text-xs text-ink-500 dark:border-ink-800 dark:bg-ink-900/60 dark:text-ink-400">
                <th className="p-4 font-medium">Employee</th>
                <th className="p-4 font-medium">Designation</th>
                <th className="p-4 font-medium">Company</th>
                <th className="p-4 font-medium">Site</th>
                <th className="p-4 font-medium">Joining date</th>
                <th className="p-4 font-medium">Joining status</th>
                <th className="p-4 font-medium">Account</th>
                <th className="p-4 text-right font-medium">Actions</th>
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
                      className="border-b border-ink-50 last:border-0 dark:border-ink-800/60"
                    >
                      <td className="p-4">
                        <div className="flex items-center gap-5">
                          <div className="min-w-[110px] font-semibold text-ink-800 dark:text-ink-100">
                            {employee.employeeId || "ID not generated"}
                          </div>
                          <div className="font-medium text-ink-600 dark:text-ink-300">
                            {name}
                          </div>
                        </div>
                      </td>

                      <td className="p-4 text-ink-600 dark:text-ink-300">
                        {employee.employmentDetails?.designation || "—"}
                      </td>

                      <td className="p-4 text-ink-600 dark:text-ink-300">
                        {employee.employmentDetails?.company || "—"}
                      </td>

                      <td className="p-4 text-ink-600 dark:text-ink-300">
                        {employee.employmentDetails?.clientSite || "—"}
                      </td>

                      <td className="p-4 text-ink-600 dark:text-ink-300">
                        {formatDate(
                          employee.personalDetails?.dateOfJoining ||
                            employee.employmentDetails?.joinedAt
                        )}
                      </td>

                      <td className="p-4">
                        <Badge status={getStatusLabel(employee.status)} />
                      </td>

                      <td className="p-4">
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

                      <td className="p-4">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            className="btn-ghost !px-3 !py-1.5 text-xs"
                            onClick={() => handleViewEmployee(employee._id)}
                          >
                            View
                          </button>

                          {canManage && (
                            <button
                              type="button"
                              disabled={actionLoading === employee._id}
                              onClick={() => handleToggleActive(employee)}
                              className={`btn-ghost !px-3 !py-1.5 text-xs ${
                                employee.isActive
                                  ? "text-red-600"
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
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => {
            if (!detailsLoading) {
              setSelectedEmployee(null);
              setDetailsError("");
            }
          }}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-ink-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-ink-900 dark:text-white">
                  Employee Details
                </h2>
                <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
                  Employee record information
                </p>
              </div>

              <button
                type="button"
                className="btn-ghost"
                disabled={detailsLoading}
                onClick={() => {
                  setSelectedEmployee(null);
                  setDetailsError("");
                }}
              >
                Close
              </button>
            </div>

            {detailsLoading ? (
              <p className="py-10 text-center text-sm text-ink-500">
                Loading employee details...
              </p>
            ) : detailsError ? (
              <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
                {detailsError}
              </p>
            ) : selectedEmployee ? (
              <>
                <div className="mb-5 rounded-xl bg-primary-50 p-4 dark:bg-primary-900/20">
                  <p className="text-xs text-primary-600 dark:text-primary-300">
                    Employee ID
                  </p>
                  <h3 className="mt-1 text-xl font-bold text-ink-900 dark:text-white">
                    {selectedEmployee.employeeId || "ID not generated"}
                  </h3>
                  <p className="mt-1 text-sm text-ink-600 dark:text-ink-300">
                    {getName(selectedEmployee)}
                  </p>
                </div>

                <h3 className="mb-3 font-semibold text-ink-900 dark:text-white">
                  Employment Information
                </h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <DetailItem
                    label="Designation"
                    value={selectedEmployee.employmentDetails?.designation}
                  />
                  <DetailItem
                    label="Company"
                    value={selectedEmployee.employmentDetails?.company}
                  />
                  <DetailItem
                    label="Client Site"
                    value={selectedEmployee.employmentDetails?.clientSite}
                  />
                  <DetailItem
                    label="Site Location"
                    value={selectedEmployee.employmentDetails?.siteLocation}
                  />
                  <DetailItem
                    label="Joining Date"
                    value={formatDate(
                      selectedEmployee.personalDetails?.dateOfJoining ||
                        selectedEmployee.employmentDetails?.joinedAt
                    )}
                  />
                  <DetailItem
                    label="Joining Status"
                    value={getStatusLabel(selectedEmployee.status)}
                  />
                  <DetailItem
                    label="Account Status"
                    value={selectedEmployee.isActive ? "Active" : "Inactive"}
                  />
                </div>

                <div className="mt-5 flex justify-end">
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => setSelectedEmployee(null)}
                  >
                    Close Details
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
