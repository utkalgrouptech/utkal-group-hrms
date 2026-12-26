
import { Navigate, Routes, Route } from "react-router-dom";

import Layout from "./components/layout/Layout";
import ProtectedRoute from "./components/layout/ProtectedRoute";
import { HQ_ROLES, ROLES, useAuth } from "./context/AuthContext";

import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Employees from "./pages/Employees";
import Attendance from "./pages/Attendance";
import Leaves from "./pages/Leaves";
import Tasks from "./pages/Tasks";
import Payroll from "./pages/Payroll";
import Exits from "./pages/Exits";
import DutySchedule from "./pages/DutySchedule";
import Overtime from "./pages/Overtime";
import Deductions from "./pages/Deductions";
import ToPay from "./pages/ToPay";
import Machines from "./pages/Machines";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";
import EmployeeApplication from "./pages/EmployeeApplication";
import DocumentVerification from "./pages/DocumentVerification";
import AdminManagement from "./pages/AdminManagement";
import MyPage from "./pages/MyPage";

const HRMS_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
  ROLES.HR,
];

const Home = () => (useAuth().user.role === ROLES.ACCOUNTS ? <ToPay /> : <Dashboard />);

// Pages added with one line each: [path, page, who may open it]
const MORE_PAGES = [
  ["/duties", DutySchedule, HRMS_ROLES],
  ["/machines", Machines, HRMS_ROLES],
  ["/leaves", Leaves, HRMS_ROLES],
  ["/tasks", Tasks, HRMS_ROLES],
  ["/overtime", Overtime],
  ["/deductions", Deductions],
  ["/payroll", Payroll],
  ["/to-pay", ToPay, HQ_ROLES],
  ["/settings", Settings],
];

export default function App() {
  const { user, loading } = useAuth();

  // Employees get their own page and none of the HRMS screens.
  if (!loading && user?.role === ROLES.EMPLOYEE) {
    return (
      <Routes>
        <Route path="/" element={<MyPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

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
        <Route path="/" element={<Home />} />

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

        {MORE_PAGES.map(([path, Page, roles]) => (
          <Route
            key={path}
            path={path}
            element={
              <ProtectedRoute allowedRoles={roles}>
                <Page />
              </ProtectedRoute>
            }
          />
        ))}
      </Route>
    </Routes>
  );
}
