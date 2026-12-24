
import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ROLES } from "../../context/AuthContext";
import Icon from "../ui/Icon";
import logoOnNavy from "../../assets/utkal-group-logo-dark.png";


const EMPLOYEE_ITEMS = [
  {
    to: "/employee-application",
    label: "Add New Employee",
    icon: "user-plus",
    roles: [ROLES.HR],
  },
  {
    to: "/employees",
    label: "All Employees",
    icon: "users",
    roles: [ROLES.HR, ROLES.ADMIN, ROLES.SUPER_ADMIN],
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
      {
        to: "/leaves",
        label: "Leaves",
        icon: "calendar",
        roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.HR],
      },
      {
        to: "/tasks",
        label: "Tasks",
        icon: "list",
        roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.HR],
      },
      {
        to: "/payroll",
        label: "Payroll",
        icon: "wallet",
        roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.HR],
      },
      {
        to: "/exits",
        label: "Exits & Settlement",
        icon: "exit",
        roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN],
      },
      {
        to: "/settings",
        label: "Settings",
        icon: "sliders",
        roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.HR],
      },
    ],
  },
];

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

    return (currentStatus || "") === (item.status || "");
  };

  // Main links turn into a white pill; employee sub-links stay subtle.
  const linkClass = (isActive) =>
    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
      isActive
        ? "bg-white text-brand-700 shadow-sm"
        : "text-white/80 hover:bg-white/10 hover:text-white"
    }`;

  const subLinkClass = (isActive) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
      isActive
        ? "bg-white/15 font-semibold text-white"
        : "text-white/70 hover:bg-white/10 hover:text-white"
    }`;

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-ink-950/60 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed left-0 top-0 z-50 flex h-screen w-64 flex-col
        bg-brand-800 bg-brand-panel text-white
        transition-transform duration-300
        ${open ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}
      >
        <div className="shrink-0 px-6 pb-5 pt-6">
          <img src={logoOnNavy} alt="Utkal Group" className="h-8 w-auto" />
          <p className="mt-2.5 text-[10px] font-medium uppercase tracking-[0.2em] text-white/70">
            One Roof Every Solution
          </p>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-6 pt-2 [scrollbar-color:rgba(255,255,255,0.25)_transparent]">
          <div>
            <p className="mb-3 px-3 text-[10px] font-semibold tracking-[1.5px] text-white/60">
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
                    <Icon name="grid" />
                    <span>Dashboard</span>
                    {isActive && (
                      <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-accent-orange" />
                    )}
                  </>
                )}
              </NavLink>

              {/* Employee Management */}
              <div>
                <button
                  type="button"
                  aria-expanded={employeeMenuOpen}
                  onClick={() => setEmployeeMenuOpen((prev) => !prev)}
                  className={linkClass(isEmployeeSection && !employeeMenuOpen) + " w-full"}
                >
                  <Icon name="users" />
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
                  <div className="ml-3 mt-1 space-y-1 border-l border-white/20 pl-2">
                    {visibleEmployeeItems.map((item) => {
                      const active = isEmployeeItemActive(item);

                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={onClose}
                          className={subLinkClass(active)}
                        >
                          <Icon name={item.icon} size={16} />

                          <span>{item.label}</span>

                          {active && (
                            <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-accent-orange" />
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
          <Icon name={item.icon} />
          <span>{item.label}</span>
          {isActive && (
            <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-accent-orange" />
          )}
        </>
      )}
    </NavLink>
  ))}
            </div>
          </div>
        </nav>

        <div className="shrink-0 border-t border-white/15 px-6 py-4">
          <p className="text-xs font-semibold">Utkal Group HRMS</p>
          <p className="mt-0.5 text-[11px] text-white/70">Version 1.0.0</p>
        </div>
      </aside>
    </>
  );
}
