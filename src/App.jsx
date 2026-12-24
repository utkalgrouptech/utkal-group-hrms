
import { Routes, Route } from "react-router-dom";

import Layout from "./components/layout/Layout";
import ProtectedRoute from "./components/layout/ProtectedRoute";
import { ROLES } from "./context/AuthContext";

import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Employees from "./pages/Employees";
import Attendance from "./pages/Attendance";
import Leaves from "./pages/Leaves";
import Tasks from "./pages/Tasks";
import Payroll from "./pages/Payroll";
import Exits from "./pages/Exits";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";
import EmployeeApplication from "./pages/EmployeeApplication";
import DocumentVerification from "./pages/DocumentVerification";
import AdminManagement from "./pages/AdminManagement";

const HRMS_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
  ROLES.HR,
];

const HQ_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
];

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Dashboard />} />

        <Route
          path="/employees"
          element={
            <ProtectedRoute allowedRoles={HRMS_ROLES}>
              <Employees />
            </ProtectedRoute>
          }
        />

        <Route
          path="/employee-application"
          element={
            <ProtectedRoute allowedRoles={HRMS_ROLES}>
              <EmployeeApplication />
            </ProtectedRoute>
          }
        />

        <Route
          path="/document-verification"
          element={
            <ProtectedRoute allowedRoles={HQ_ROLES}>
              <DocumentVerification />
            </ProtectedRoute>
          }
        />

        {/* Admin Account Management */}
        <Route
          path="/admin-management"
          element={
            <ProtectedRoute allowedRoles={HQ_ROLES}>
              <AdminManagement />
            </ProtectedRoute>
          }
        />

        <Route
          path="/attendance"
          element={
            <ProtectedRoute allowedRoles={HRMS_ROLES}>
              <Attendance />
            </ProtectedRoute>
          }
        />

        <Route
          path="/reports"
          element={
            <ProtectedRoute allowedRoles={HRMS_ROLES}>
              <Reports />
            </ProtectedRoute>
          }
        />

        <Route
          path="/exits"
          element={
            <ProtectedRoute allowedRoles={HQ_ROLES}>
              <Exits />
            </ProtectedRoute>
          }
        />

        <Route path="/leaves" element={<Leaves />} />
        <Route path="/tasks" element={<Tasks />} />
        <Route path="/payroll" element={<Payroll />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
    </Routes>
  );
}
