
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
};

export const ROLE_LABEL = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "HQ Admin",
  HR: "Site HR",
};

const STORAGE_KEY = "utkalGroupHRMSUser";
const TOKEN_KEY = "utkalGroupHRMSToken";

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
        const response = await api.get("/auth/profile");

        if (response.data.success && response.data.admin) {
          const admin = response.data.admin;

          const profile = {
            id: admin._id,
            name: admin.name,
            email: admin.email,
            role: admin.role,
            assignedCompany: admin.assignedCompany || null,
            assignedSite: admin.assignedSite || "",
          };

          setUser(profile);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
        } else {
          throw new Error("Invalid session");
        }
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
  const login = async (email, password) => {
    try {
      const response = await api.post("/auth/login", {
        email: email.trim(),
        password,
      });

      if (!response.data.success || !response.data.token) {
        return {
          ok: false,
          error: response.data.message || "Login failed",
        };
      }

      localStorage.setItem(TOKEN_KEY, response.data.token);

      // Fetch the latest admin profile and site assignment
      const profileResponse = await api.get("/auth/profile");

      const admin = profileResponse.data.admin;

      const profile = {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        assignedCompany: admin.assignedCompany || null,
        assignedSite: admin.assignedSite || "",
      };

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
    const response = await api.post("/auth/change-password", {
      currentPassword,
      newPassword,
    });
    localStorage.setItem(TOKEN_KEY, response.data.token);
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
