
import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import Leaf from "../ui/Leaf";
import { useAuth } from "../../context/AuthContext";

const TITLES = {
  "/": "Dashboard",
  "/employees": "Employees",
  "/employee-application": "New Employee Application",
  "/document-verification": "Document Verification",
  "/admin-management": "Admin Management",
  "/attendance": "Attendance",
  "/leaves": "Leaves",
  "/tasks": "Tasks",
  "/payroll": "Payroll",
  "/exits": "Exits & Settlement",
  "/reports": "Attendance Reports",
  "/settings": "Settings",
};

export default function Layout() {
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const title = TITLES[location.pathname] || "Utkal Group HRMS";

  return (
    <div className="min-h-screen bg-ink-50 dark:bg-ink-950">
      <Sidebar
        role={user.role}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Faint leaf in the corner, like the brochure's back cover */}
      <div className="pointer-events-none fixed -bottom-24 -right-16 text-brand-600 opacity-[0.04] dark:text-white dark:opacity-[0.03]">
        <Leaf mono className="h-[520px] w-auto" />
      </div>

      <div className="relative min-w-0 lg:pl-64">
        <Topbar
          onMenuClick={() => setSidebarOpen(true)}
          title={title}
        />

        <main className="mx-auto max-w-[1600px] p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
