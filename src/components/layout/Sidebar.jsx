
import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ROLES } from "../../context/AuthContext";


const EMPLOYEE_ITEMS = [
  {
    to: "/employee-application",
    label: "Add New Employee",
    icon: "user-plus",
    roles: [ROLES.HR],
  },
  {
    to: "/employees?status=DRAFT",
    label: "Draft Employees",
    icon: "file",
    status: "DRAFT",
    roles: [ROLES.HR, ROLES.ADMIN, ROLES.SUPER_ADMIN],
  },
  {
    to: "/employees?status=SUBMITTED",
    label: "Submitted Employees",
    icon: "send",
    status: "SUBMITTED",
    roles: [ROLES.HR, ROLES.ADMIN, ROLES.SUPER_ADMIN],
  },
  {
    to: "/employees?status=UNDER_VERIFICATION",
    label: "Under Verification",
    icon: "clipboard-check",
    status: "UNDER_VERIFICATION",
    roles: [ROLES.ADMIN, ROLES.SUPER_ADMIN],
  },
  {
    to: "/employees?status=CORRECTION_REQUIRED",
    label: "Correction Required",
    icon: "alert",
    status: "CORRECTION_REQUIRED",
    roles: [ROLES.HR, ROLES.ADMIN, ROLES.SUPER_ADMIN],
  },
  {
    to: "/employees?status=APPROVED",
    label: "Approved Employees",
    icon: "check",
    status: "APPROVED",
    roles: [ROLES.HR, ROLES.ADMIN, ROLES.SUPER_ADMIN],
  },
  {
    to: "/employees?status=REJECTED",
    label: "Rejected Employees",
    icon: "x",
    status: "REJECTED",
    roles: [ROLES.HR, ROLES.ADMIN, ROLES.SUPER_ADMIN],
  },
];

const NAV_ITEMS = [
  {
    section: "WORKSPACE",
    items: [
      {
        to: "/",
        label: "Dashboard",
        icon: "grid",
        roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.HR],
      },
      {
        to: "/document-verification",
        label: "Document Verification",
        icon: "clipboard-check",
        roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN],
      },
      {
        to: "/admin-management",
        label: "Admin Management",
        icon: "user-cog",
        roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN],
      },
      {
        to: "/attendance",
        label: "Attendance",
        icon: "clock",
        roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.HR],
      },
      {
        to: "/reports",
        label: "Attendance Reports",
        icon: "chart",
        roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.HR],
      },
    ],
  },
];

const ICONS = {
  "user-plus": (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="10" cy="7" r="4" />
      <line x1="19" y1="8" x2="19" y2="14" />
      <line x1="22" y1="11" x2="16" y2="11" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="10" cy="7" r="4" />
      <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  "clipboard-check": (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4.5h6a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1Z" />
      <path d="m9 13 2 2 4-4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  chart: (
    <>
      <path d="M3 3v18h18" />
      <path d="m7 14 4-4 4 4 6-7" />
    </>
  ),
  "user-cog": (
    <>
      <circle cx="10" cy="8" r="4" />
      <path d="M2 21v-2a6 6 0 0 1 12 0v2" />
      <circle cx="19" cy="16" r="2.5" />
      <path d="M19 12.5v-1.5M19 21v-1.5M15.5 16H14M24 16h-1.5" />
    </>
  ),
  file: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6M8 13h8M8 17h6" />
    </>
  ),
  send: (
    <>
      <path d="m22 2-7 20-4-9-9-4Z" />
      <path d="M22 2 11 13" />
    </>
  ),
  alert: (
    <>
      <path d="M12 9v4M12 17h.01" />
      <path d="M10.3 3.9 2.5 17.4A2 2 0 0 0 4.2 20h15.6a2 2 0 0 0 1.7-2.6L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  x: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15 9-6 6m0-6 6 6" />
    </>
  ),
};

function NavIcon({ name }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

export default function Sidebar({ role, open, onClose }) {
  const location = useLocation();

  const isEmployeeSection =
    location.pathname === "/employees" ||
    location.pathname === "/employee-application";

  const [employeeMenuOpen, setEmployeeMenuOpen] =
    useState(isEmployeeSection);

  const visibleEmployeeItems = EMPLOYEE_ITEMS.filter(
    (item) => !item.roles || item.roles.includes(role)
  );

  const isEmployeeItemActive = (item) => {
    if (item.to === "/employee-application") {
      return location.pathname === item.to;
    }

    if (location.pathname !== "/employees") return false;

    const currentStatus = new URLSearchParams(location.search).get("status");

    return currentStatus === item.status;
  };

  const linkClass = (isActive) =>
    `group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-all duration-200 ${
      isActive
        ? "bg-brand-50 text-brand-700 shadow-sm dark:bg-brand-950 dark:text-brand-300"
        : "text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:text-ink-300 dark:hover:bg-ink-800 dark:hover:text-white"
    }`;

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed left-0 top-0 z-50 flex h-screen w-64 flex-col
        border-r border-slate-200 bg-white
        transition-transform duration-300
        dark:border-ink-800 dark:bg-ink-900
        ${open ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}
      >
        <div className="flex h-[72px] shrink-0 items-center gap-3 border-b border-slate-100 px-6 dark:border-ink-800">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-xl font-bold text-white shadow-sm">
            U
          </div>

          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              Utkal Group
            </h2>
            <p className="text-[10px] font-semibold uppercase tracking-[2px] text-slate-400">
              Human Resources
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-7 overflow-y-auto px-4 py-7">
          <div>
            <p className="mb-3 px-3 text-[10px] font-bold tracking-[1.5px] text-slate-400">
              WORKSPACE
            </p>

            <div className="space-y-1">
              <NavLink
                to="/"
                end
                onClick={onClose}
                className={({ isActive }) => linkClass(isActive)}
              >
                {({ isActive }) => (
                  <>
                    <NavIcon name="grid" />
                    <span>Dashboard</span>
                    {isActive && (
                      <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-600" />
                    )}
                  </>
                )}
              </NavLink>

              {/* Employee Management */}
              <div>
                <button
                  type="button"
                  onClick={() => setEmployeeMenuOpen((prev) => !prev)}
                  className={linkClass(isEmployeeSection) + " w-full"}
                >
                  <NavIcon name="users" />
                  <span className="flex-1 text-left">
                    Employee Management
                  </span>
                  <svg
                    className={`h-4 w-4 transition-transform ${
                      employeeMenuOpen ? "rotate-180" : ""
                    }`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>

                {employeeMenuOpen && (
                  <div className="ml-3 mt-1 space-y-1 border-l border-slate-200 pl-3 dark:border-ink-700">
                    {visibleEmployeeItems.map((item) => {
                      const active = isEmployeeItemActive(item);

                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={onClose}
                          className={linkClass(active)}
                        >
                          <span
                            className={
                              active
                                ? "text-brand-600 dark:text-brand-400"
                                : "text-slate-400"
                            }
                          >
                            <NavIcon name={item.icon} />
                          </span>

                          <span>{item.label}</span>

                          {active && (
                            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-600" />
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>

              {NAV_ITEMS[0].items
  .filter(
    (item) => item.to !== "/" && item.roles.includes(role)
  )
  .map((item) => (
    <NavLink
      key={item.to}
      to={item.to}
      onClick={onClose}
      className={({ isActive }) => linkClass(isActive)}
    >
      {({ isActive }) => (
        <>
          <NavIcon name={item.icon} />
          <span>{item.label}</span>
          {isActive && (
            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-600" />
          )}
        </>
      )}
    </NavLink>
  ))}
            </div>
          </div>
        </nav>

        <div className="shrink-0 border-t border-slate-100 p-5 dark:border-ink-800">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-ink-800">
            <p className="text-xs font-semibold text-slate-700 dark:text-white">
              Utkal Group HRMS
            </p>
            <p className="mt-1 text-[10px] text-slate-400">
              Employee Management System
            </p>
            <p className="mt-2 text-[10px] text-slate-400">
              Version 1.0.0
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
