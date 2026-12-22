
import { Navigate } from "react-router-dom";
import { useAuth, ROLES } from "../../context/AuthContext";

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth();

  // Wait until backend session verification finishes
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Loading Utkal Group HRMS...
      </div>
    );
  }

  // Redirect unauthenticated users
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // SUPER_ADMIN always has full access
  if (user.role === ROLES.SUPER_ADMIN) {
    return children;
  }

  // Check permissions for other roles
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
}
