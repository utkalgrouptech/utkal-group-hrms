import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import ChartCard from "../components/charts/ChartCard";
import ColumnChart from "../components/charts/ColumnChart";
import RankedBars from "../components/charts/RankedBars";
import ActionMenu from "../components/ui/ActionMenu";
import CompanySelect from "../components/ui/CompanySelect";
import FormField from "../components/ui/FormField";
import PageHeader from "../components/ui/PageHeader";
import Notice from "../components/ui/Notice";
import Modal from "../components/ui/Modal";
import Icon from "../components/ui/Icon";
import Pager from "../components/ui/Pager";
import Person from "../components/ui/Person";
import Pill from "../components/ui/Pill";
import StatCard from "../components/ui/StatCard";
import api from "../api/axios";
import { EMPLOYMENT_TYPES, employmentType } from "../data/workOptions";
import { companyName } from "../data/companies";
import { useAuth, ROLES } from "../context/AuthContext";
import useApi from "../hooks/useApi";
import { saveCsv } from "../utils/download";
import { errorMessage, plural, todayStr, topRows } from "../utils/format";
import EmployeeDetails, {
  EDITABLE_STATUSES,
  formatDate,
} from "../components/employees/EmployeeDetails";
import {
  CorrectDetails,
  RecordExit,
  Rejoin,
  Transfer,
} from "../components/employees/EmploymentChanges";
import EmployeeLogin from "../components/employees/EmployeeLogin";
import JoiningKitViewer from "../components/employees/JoiningKitViewer";

const PAGE_SIZE = 20;

const STATUS_OPTIONS = [
  { value: "", label: "All joining statuses" },
  { value: "DRAFT", label: "Draft", tone: "gray" },
  { value: "SUBMITTED", label: "Submitted", tone: "blue" },
  { value: "UNDER_VERIFICATION", label: "Under verification", tone: "blue" },
  { value: "WAITING", label: "With HQ (both of these)" },
  { value: "CORRECTION_REQUIRED", label: "Correction required", tone: "orange" },
  { value: "APPROVED", label: "Approved", tone: "green" },
  { value: "REJECTED", label: "Rejected", tone: "red" },
];

const getName = (employee) =>
  employee.personalDetails?.name || "Unnamed employee";

const editLink = (employee) => `/employee-application?id=${employee._id}`;
const hasJoiningKit = (employee) =>
  employee.status === "APPROVED" && Boolean(employee.employeeId);
const isEditable = (employee) => EDITABLE_STATUSES.includes(employee.status);

const joinedOn = (employee) =>
  formatDate(employee.personalDetails?.dateOfJoining || employee.employmentDetails?.joinedAt);

// 45 months -> "3.8 years"
const serviceText = (months) =>
  months < 12 ? plural(months, "month") : plural(+(months / 12).toFixed(1), "year");

const getStatusLabel = (status) =>
  STATUS_OPTIONS.find((option) => option.value === status)?.label ||
  status ||
  "Unknown";

function StatusPill({ employee }) {
  if (employee.status === "APPROVED" && !employee.isActive) return <Pill>Inactive</Pill>;
  const option = STATUS_OPTIONS.find(({ value }) => value === employee.status);
  return <Pill tone={option?.tone}>{getStatusLabel(employee.status)}</Pill>;
}

// The numbers and charts above the list
function Overview({ data, isHQ }) {
  const named = (list, label = (name) => name) =>
    list.map(({ name, count }) => ({ key: name, name: label(name), value: count }));
  const split = isHQ ? named(data.companies, companyName) : named(data.designations);

  return (
    <>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Active employees" value={data.active} note={`${data.joinedLately} joined in the last 3 months`} icon="users" />
        <StatCard label="Applications open" value={data.openApplications} note="Not approved yet" tone={data.openApplications ? "warn" : undefined} icon="file" />
        <StatCard label="Average service" value={serviceText(data.averageService)} note={`Longest is ${serviceText(data.longestService)}`} icon="clock" />
        <StatCard label="Moved site" value={data.movedSite} note={`Transfers in ${todayStr().slice(0, 4)}`} icon="swap" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard
          title={isHQ ? "By company" : "By designation"}
          subtitle="Active employees"
          columns={[isHQ ? "Company" : "Designation", "Employees"]}
          rows={split.map((row) => [row.name, row.value])}
          empty="Employees appear here once they are approved."
        >
          <RankedBars rows={topRows(split, 6, isHQ ? "other companies" : "other designations")} />
        </ChartCard>
        <ChartCard title="Length of service" subtitle="Active employees" columns={["Service", "Employees"]} rows={data.active ? data.service.map((row) => [row.name, row.count]) : []} empty="Employees appear here once they are approved.">
          <ColumnChart data={data.service} xKey="name" series={[["count", "Employees"]]} labels height={240} />
        </ChartCard>
        <ChartCard title="Age groups" subtitle="Active employees" columns={["Age", "Employees"]} rows={data.active ? data.ages.map((row) => [row.name, row.count]) : []} empty="Employees appear here once they are approved.">
          <ColumnChart data={data.ages} xKey="name" series={[["count", "Employees"]]} labels height={240} />
        </ChartCard>
      </div>
    </>
  );
}

export default function Employees() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const canManage = [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(user?.role);

  const [employees, setEmployees] = useState([]);
  const [search, setSearch] = useState("");
  const [searchParams] = useSearchParams();
  // Empty on the All Employees page, which also lists inactive employees.
  const urlStatus = searchParams.get("status") || "";
  const defaultActive = urlStatus ? "true" : "";

  const [status, setStatus] = useState(urlStatus);
  const [activeFilter, setActiveFilter] = useState(defaultActive);
  const [company, setCompany] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [downloading, setDownloading] = useState(false);

  // Shown on the full list only; a status list goes straight to the people
  const overview = useApi(urlStatus ? null : `/insights/employees${company ? `?company=${company}` : ""}`);

  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState("");

  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [kitEmployee, setKitEmployee] = useState(null);
  const [loginEmployee, setLoginEmployee] = useState(null);
  // The open dialog for an approved employee: { type, employee }
  const [change, setChange] = useState(null);
  const [success, setSuccess] = useState("");

  useEffect(() => {
    setStatus(urlStatus);
    setActiveFilter(defaultActive);
    setPage(1);
  }, [urlStatus, defaultActive]);

  const loadPage = useCallback(
    async (pageNumber, limit) => {
      const response = await api.get("/employees", {
        params: {
          page: pageNumber,
          limit,
          search: search.trim() || undefined,
          status: status || undefined,
          company: company || undefined,
          employmentType: type || undefined,
          isActive: activeFilter || undefined,
        },
      });
      return response.data;
    },
    [search, status, activeFilter, company, type]
  );

  const fetchEmployees = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await loadPage(page, PAGE_SIZE);
      setEmployees(data.employees || []);
      setTotal(data.totalEmployees || 0);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load employees. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [page, loadPage]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  useEffect(() => {
    setPage(1);
  }, [search, status, activeFilter, company, type]);

  // Everyone the filters match, not only the page on screen
  const downloadList = async () => {
    try {
      setDownloading(true);
      setError("");
      const everyone = [];
      let more = true;
      for (let number = 1; more; number += 1) {
        const data = await loadPage(number, 100);
        everyone.push(...data.employees);
        more = number < data.totalPages;
      }
      saveCsv(
        [
          ["Employee ID", "Name", "Designation", "Employment type", "Company", "Site", "Joining date", "Joining status", "Account"],
          ...everyone.map((employee) => [
            employee.employeeId || "",
            getName(employee),
            employee.employmentDetails?.designation || "",
            employmentType(employee.employmentDetails?.employmentType),
            companyName(employee.employmentDetails?.company),
            employee.employmentDetails?.clientSite || "",
            joinedOn(employee),
            getStatusLabel(employee.status),
            employee.isActive ? "Active" : "Inactive",
          ]),
        ],
        `Employees-${todayStr()}.csv`
      );
    } catch (err) {
      setError(errorMessage(err, "Unable to download the list."));
    } finally {
      setDownloading(false);
    }
  };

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

    if (!currentlyActive && employee.status === "APPROVED") {
      openChange("rejoin", employee);
      return;
    }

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
    change && { edit: CorrectDetails, transfer: Transfer, exit: RecordExit, rejoin: Rejoin }[change.type];

  const actionsFor = (employee) => {
    const approved = canManage && employee.status === "APPROVED";
    return [
      isEditable(employee) && { label: "Edit", icon: "edit", onClick: () => navigate(editLink(employee)) },
      approved && { label: "Edit", icon: "edit", onClick: () => openChange("edit", employee) },
      hasJoiningKit(employee) && { label: "Joining kit PDF", icon: "file", onClick: () => setKitEmployee(employee) },
      employee.status === "APPROVED" && employee.isActive && { label: "Employee login", icon: "users", onClick: () => setLoginEmployee(employee) },
      approved && employee.isActive && { label: "Transfer", icon: "swap", onClick: () => openChange("transfer", employee) },
      approved && { label: "Record exit", icon: "exit", onClick: () => openChange("exit", employee) },
      canManage && {
        label: employee.isActive ? "Deactivate" : "Activate",
        icon: employee.isActive ? "x" : "check",
        danger: employee.isActive,
        disabled: actionLoading === employee._id,
        onClick: () => handleToggleActive(employee),
      },
      employee.status === "DRAFT" && {
        label: "Delete draft",
        icon: "close",
        danger: true,
        disabled: actionLoading === employee._id,
        onClick: () => handleDeleteDraft(employee),
      },
    ];
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={urlStatus ? `${getStatusLabel(urlStatus)} employees` : "All Employees"}
        subtitle={canManage ? "Search, view and update everyone in the group." : "Search, view and update everyone at your site."}
      >
        <button type="button" className="btn-outline" disabled={downloading || !total} onClick={downloadList}>
          <Icon name="download" size={16} /> {downloading ? "Preparing..." : "Download list"}
        </button>
        {!canManage && (
          <Link to="/employee-application" className="btn-primary">
            <Icon name="user-plus" size={16} /> Add new employee
          </Link>
        )}
      </PageHeader>

      <Notice>{overview.error}</Notice>
      {!urlStatus && overview.data && <Overview data={overview.data} isHQ={canManage} />}

      <Notice>{error}</Notice>
      <Notice type="success">{success}</Notice>

      <section className="card">
        <div className="flex flex-wrap items-end gap-3 p-5">
          <FormField
            label="Search"
            type="search"
            className="min-w-[220px] flex-1"
            placeholder="Name, employee ID, company or site"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {canManage && <CompanySelect value={company} onChange={setCompany} />}
          <FormField label="Joining status" className="w-[200px] max-w-full" value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </FormField>
          <FormField label="Employment type" className="w-[170px]" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All</option>
            {Object.entries(EMPLOYMENT_TYPES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            <option value="NONE">Not set</option>
          </FormField>
          <FormField label="Account" className="w-[130px]" value={activeFilter} onChange={(e) => setActiveFilter(e.target.value)}>
            <option value="">All</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </FormField>
        </div>

        <div className="relative overflow-x-auto">
          <table className="table-cards w-full min-w-[880px] text-sm">
            <thead>
              <tr className="table-head border-t">
                <th className="px-5 py-3">Employee</th>
                <th className="px-3 py-3">Designation</th>
                <th className="px-3 py-3">Company and site</th>
                <th className="px-3 py-3">Joining date</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {employees.map((employee) => {
                const name = getName(employee);
                return (
                  <tr key={employee._id} className="table-row">
                    <td className="px-5 py-2.5"><Person name={name} detail={employee.employeeId || "ID not generated"} /></td>
                    <td className="px-3 py-2.5">
                      {employee.employmentDetails?.designation || "—"}
                      <span className="block text-xs text-ink-500 dark:text-ink-300">{employmentType(employee.employmentDetails?.employmentType)}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="block text-ink-900 dark:text-ink-100">{companyName(employee.employmentDetails?.company)}</span>
                      <span className="block text-xs text-ink-500">{employee.employmentDetails?.clientSite || "—"}</span>
                    </td>
                    <td data-label="Joined" className="whitespace-nowrap px-3 py-2.5">{joinedOn(employee)}</td>
                    <td className="px-3 py-2.5"><StatusPill employee={employee} /></td>
                    <td className="px-5 py-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" className="btn-soft btn-small" aria-label={`View ${name}`} onClick={() => handleViewEmployee(employee._id)}>
                          View
                        </button>
                        <ActionMenu label={`More for ${name}`} items={actionsFor(employee)} />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {employees.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-ink-500">{loading ? "Loading employees..." : "No employees found."}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager page={page} limit={PAGE_SIZE} total={total} disabled={loading} onChange={setPage} />
      </section>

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

      {loginEmployee && <EmployeeLogin employee={loginEmployee} onClose={() => setLoginEmployee(null)} />}

      {kitEmployee && (
        <JoiningKitViewer
          employee={kitEmployee}
          onClose={() => setKitEmployee(null)}
        />
      )}
    </div>
  );
}
