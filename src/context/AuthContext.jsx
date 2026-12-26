
import {
  createContext,
  useContext,
  useState,
  useEffect,
} from "react";

import api from "../api/axios";

export const ROLES = {
  SUPER_ADMIN: "SUPER_ADMIN",
  ADMIN: "ADMIN",
  HR: "HR",
  ACCOUNTS: "ACCOUNTS",
  EMPLOYEE: "EMPLOYEE", // an employee's own login, which opens only their own page
};

export const ROLE_LABEL = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "HQ Admin",
  HR: "Site HR",
  ACCOUNTS: "Accounts",
  EMPLOYEE: "Employee",
};

export const HQ_ROLES = [ROLES.SUPER_ADMIN, ROLES.ADMIN];
export const isHQ = (user) => HQ_ROLES.includes(user?.role);

const STORAGE_KEY = "utkalGroupHRMSUser";
const TOKEN_KEY = "utkalGroupHRMSToken";

// Employees sign in with their employee ID, everyone else with an email address.
const isEmployeeId = (text) => !text.includes("@");

// Asks the server who is signed in. Employees have their own address for it.
const loadProfile = async (isEmployee) => {
  if (isEmployee) {
    const { data } = await api.get("/me");
    return { ...data.me, role: ROLES.EMPLOYEE, mustChangePassword: data.mustChangePassword };
  }
  const { data } = await api.get("/auth/profile");
  const { admin } = data;
  return {
    id: admin._id,
    name: admin.name,
    email: admin.email,
    role: admin.role,
    assignedCompany: admin.assignedCompany || null,
    assignedSite: admin.assignedSite || "",
  };
};

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [loading, setLoading] = useState(true);

  // Verify the saved token with the backend when the app starts
  useEffect(() => {
    const verifySession = async () => {
      const token = localStorage.getItem(TOKEN_KEY);

      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const profile = await loadProfile(user?.role === ROLES.EMPLOYEE);
        setUser(profile);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      } catch (error) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(STORAGE_KEY);
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    verifySession();
  }, []);

  // Real backend login
  const login = async (name, password) => {
    try {
      const employee = isEmployeeId(name);
      const response = employee
        ? await api.post("/me/login", { employeeId: name.trim(), password })
        : await api.post("/auth/login", { email: name.trim(), password });

      if (!response.data.success || !response.data.token) {
        return {
          ok: false,
          error: response.data.message || "Login failed",
        };
      }

      localStorage.setItem(TOKEN_KEY, response.data.token);

      const profile = await loadProfile(employee);
      setUser(profile);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));

      return { ok: true };
    } catch (error) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(STORAGE_KEY);

      return {
        ok: false,
        error:
          error.response?.data?.message ||
          "Unable to connect to Utkal Group HRMS server",
      };
    }
  };

  // Every other login of this account ends, so keep the new token from the reply.
  const changePassword = async (currentPassword, newPassword) => {
    const path = user.role === ROLES.EMPLOYEE ? "/me/password" : "/auth/change-password";
    const response = await api.post(path, { currentPassword, newPassword });
    localStorage.setItem(TOKEN_KEY, response.data.token);
    if (user.mustChangePassword) {
      const profile = { ...user, mustChangePassword: false };
      setUser(profile);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    }
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(STORAGE_KEY);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, login, logout, changePassword, loading }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }

  return context;
}
