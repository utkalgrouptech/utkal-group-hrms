
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";
import StatCard from "../components/ui/StatCard";
import DepartmentPieChart from "../components/charts/DepartmentPieChart";

const getToday = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const COMPANY_NAMES = {
  UTKAL: "Utkal Group",
  UCL: "UCL",
  TOPFRONT: "Topfront",
};

const STATUS_ITEMS = [
  { key: "PRESENT", label: "Present" },
  { key: "ABSENT", label: "Absent" },
  { key: "HALF_DAY", label: "Half Day" },
  { key: "LEAVE", label: "On Leave" },
  { key: "WEEKLY_OFF", label: "Weekly Off" },
];

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const isHQ = ["ADMIN", "SUPER_ADMIN"].includes(user?.role);

  const [employees, setEmployees] = useState([]);
  const [attendance, setAttendance] = useState([]);

  const [summary, setSummary] = useState({
    total: 0,
    PRESENT: 0,
    ABSENT: 0,
    HALF_DAY: 0,
    LEAVE: 0,
    WEEKLY_OFF: 0,
  });

  const [verificationStats, setVerificationStats] = useState({
    pendingVerifications: 0,
    documentsToReview: 0,
    rejectedDocuments: 0,
    recentlyVerified: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const today = getToday();

  const loadDashboard = useCallback(async () => {
    try {
      setError("");
      setRefreshing(true);

      const [rosterResponse, attendanceResponse] = await Promise.all([
        api.get("/employees/attendance-roster"),
        api.get("/attendance/reports/daily", {
          params: { date: today },
        }),
      ]);

      const rosterData = rosterResponse.data;
      const attendanceData = attendanceResponse.data;

      if (!rosterData.success || !attendanceData.success) {
        throw new Error("Unable to load dashboard information.");
      }

      const rosterEmployees = rosterData.employees || [];

      setEmployees(rosterEmployees);
      setAttendance(attendanceData.attendance || []);

      setSummary({
        total: attendanceData.summary?.total || 0,
        PRESENT: attendanceData.summary?.PRESENT || 0,
        ABSENT: attendanceData.summary?.ABSENT || 0,
        HALF_DAY: attendanceData.summary?.HALF_DAY || 0,
        LEAVE: attendanceData.summary?.LEAVE || 0,
        WEEKLY_OFF: attendanceData.summary?.WEEKLY_OFF || 0,
      });

      // HQ employee document verification statistics
      if (isHQ) {
        try {
          const response = await api.get("/employees", {
            params: { limit: 1000 },
          });

          const verificationEmployees =
            response.data.employees || [];

          const pendingVerifications = verificationEmployees.filter(
            (employee) => employee.status === "SUBMITTED"
          ).length;

          const recentlyVerified = verificationEmployees.filter(
            (employee) => {
              if (!employee.verifiedAt) return false;

              const verifiedDate = new Date(employee.verifiedAt);
              const sevenDaysAgo = new Date();

              sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

              return (
                !Number.isNaN(verifiedDate.getTime()) &&
                verifiedDate >= sevenDaysAgo
              );
            }
          ).length;

          const reviewEmployees = verificationEmployees.filter(
            (employee) =>
              employee.status === "UNDER_VERIFICATION" ||
              employee.status === "CORRECTION_REQUIRED"
          );

          const documentSummaries = await Promise.all(
            reviewEmployees.map(async (employee) => {
              try {
                const summaryResponse = await api.get(
                  `/employees/${employee._id}/documents/summary`
                );

                return summaryResponse.data.summary || {};
              } catch (err) {
                console.error(
                  `Document summary failed for employee ${employee._id}:`,
                  err
                );

                return {};
              }
            })
          );

          const documentsToReview = documentSummaries.reduce(
            (total, item) => total + (item.pending || 0),
            0
          );

          const rejectedDocuments = documentSummaries.reduce(
            (total, item) => total + (item.rejected || 0),
            0
          );

          setVerificationStats({
            pendingVerifications,
            documentsToReview,
            rejectedDocuments,
            recentlyVerified,
          });
        } catch (verificationError) {
          console.error(
            "Verification dashboard loading error:",
            verificationError
          );
        }
      } else {
        setVerificationStats({
          pendingVerifications: 0,
          documentsToReview: 0,
          rejectedDocuments: 0,
          recentlyVerified: 0,
        });
      }
    } catch (err) {
      console.error("Dashboard loading error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to load dashboard information."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [today, isHQ]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const pendingAttendance = useMemo(() => {
    const markedEmployeeIds = new Set(
      attendance.map((record) =>
        String(record.employee?._id || record.employee)
      )
    );

    return employees.filter(
      (employee) => !markedEmployeeIds.has(String(employee._id))
    ).length;
  }, [employees, attendance]);

  const companyData = useMemo(() => {
    const counts = {};

    employees.forEach((employee) => {
      const company = employee.employmentDetails?.company;

      if (company) {
        counts[company] = (counts[company] || 0) + 1;
      }
    });

    return Object.entries(counts).map(([company, count]) => ({
      department: COMPANY_NAMES[company] || company,
      count,
    }));
  }, [employees]);

  const formattedDate = new Date(`${today}T00:00:00`).toLocaleDateString(
    "en-IN",
    {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    }
  );

  if (loading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />

          <p className="mt-3 text-sm text-ink-500 dark:text-ink-400">
            Loading dashboard...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Dashboard Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink-900 dark:text-white">
            Dashboard
          </h1>

          <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">
            Welcome back, {user?.name || "User"}
          </p>

          <p className="mt-1 text-xs text-ink-400 dark:text-ink-500">
            {formattedDate}
          </p>
        </div>

        <button
          type="button"
          onClick={loadDashboard}
          disabled={refreshing}
          className="rounded-lg border border-ink-200 bg-white px-4 py-2 text-sm font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-ink-700 dark:bg-ink-900 dark:text-ink-200 dark:hover:bg-ink-800"
        >
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* Error Message */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          <p className="font-medium">
            Dashboard data could not be loaded.
          </p>

          <p className="mt-1">{error}</p>

          <button
            type="button"
            onClick={loadDashboard}
            className="mt-2 font-semibold underline"
          >
            Try again
          </button>
        </div>
      )}

      {/* Employee Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Employees"
          value={employees.length}
          description="Active and approved employees"
        />

        <StatCard
          label="Present Today"
          value={summary.PRESENT}
          description="Attendance marked present"
          accent="green"
        />

        <StatCard
          label="Absent Today"
          value={summary.ABSENT}
          description="Attendance marked absent"
          accent="red"
        />

        <StatCard
          label="Pending Attendance"
          value={pendingAttendance}
          description="Attendance not yet marked"
          accent="orange"
        />
      </div>

      {/* HQ Employee Verification Statistics */}
      {isHQ && (
        <div>
          <div className="mb-3">
            <h2 className="font-display text-lg font-semibold text-ink-900 dark:text-white">
              Employee Document Verification
            </h2>

            <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
              Joining applications and document review overview
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: "Pending Verifications",
                value: verificationStats.pendingVerifications,
                description: "Applications awaiting HQ verification",
                color: "text-orange-600",
              },
              {
                label: "Documents to Review",
                value: verificationStats.documentsToReview,
                description: "Uploaded documents awaiting review",
                color: "text-blue-600",
              },
              {
                label: "Rejected Documents",
                value: verificationStats.rejectedDocuments,
                description: "Documents requiring correction",
                color: "text-red-600",
              },
              {
                label: "Recently Verified",
                value: verificationStats.recentlyVerified,
                description: "Applications verified in last 7 days",
                color: "text-green-600",
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate("/document-verification")}
                className="card p-5 text-left transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <p className="text-sm text-ink-500 dark:text-ink-400">
                  {item.label}
                </p>

                <p
                  className={`mt-2 font-display text-3xl font-semibold ${item.color}`}
                >
                  {item.value}
                </p>

                <p className="mt-1 text-xs text-ink-400">
                  {item.description}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Attendance Overview */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-semibold text-ink-900 dark:text-white">
                Today's Attendance Overview
              </h3>

              <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
                Actual attendance records for {today}
              </p>
            </div>

            <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700 dark:bg-brand-950 dark:text-brand-300">
              {summary.total} Records
            </span>
          </div>

          <div className="space-y-5">
            {STATUS_ITEMS.map((item) => {
              const count = summary[item.key];

              const percentage =
                summary.total > 0
                  ? Math.round((count / summary.total) * 100)
                  : 0;

              return (
                <div key={item.key}>
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span className="text-ink-600 dark:text-ink-300">
                      {item.label}
                    </span>

                    <span className="font-semibold tabular-nums text-ink-900 dark:text-white">
                      {count}

                      <span className="ml-2 text-xs font-normal text-ink-400">
                        {percentage}%
                      </span>
                    </span>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-ink-100 dark:bg-ink-800">
                    <div
                      className="h-full rounded-full bg-brand-600 transition-all duration-500"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-5 border-t border-ink-100 pt-4 dark:border-ink-800">
            <div className="flex items-center justify-between text-sm">
              <span className="text-ink-500 dark:text-ink-400">
                Attendance not marked
              </span>

              <span className="font-semibold text-orange-600 dark:text-orange-400">
                {pendingAttendance} Pending
              </span>
            </div>
          </div>
        </div>

        {/* Company Distribution */}
        <div className="card p-5">
          <h3 className="font-display font-semibold text-ink-900 dark:text-white">
            Employees by Company
          </h3>

          <p className="mb-4 mt-1 text-xs text-ink-500 dark:text-ink-400">
            Workforce distribution
          </p>

          <DepartmentPieChart data={companyData} />

          <div className="mt-3 space-y-3">
            {companyData.length === 0 ? (
              <p className="text-sm text-ink-400">
                No company data available.
              </p>
            ) : (
              companyData.map((item) => (
                <div
                  key={item.department}
                  className="flex items-center justify-between text-sm"
                >
                  <span className="text-ink-600 dark:text-ink-300">
                    {item.department}
                  </span>

                  <span className="font-semibold text-ink-900 dark:text-white">
                    {item.count}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Additional Attendance Information */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="card p-5">
          <p className="text-sm text-ink-500 dark:text-ink-400">
            Employees on Leave
          </p>

          <p className="mt-2 font-display text-2xl font-semibold text-ink-900 dark:text-white">
            {summary.LEAVE}
          </p>

          <p className="mt-1 text-xs text-ink-400">
            Based on today's attendance records
          </p>
        </div>

        <div className="card p-5">
          <p className="text-sm text-ink-500 dark:text-ink-400">
            Weekly Off
          </p>

          <p className="mt-2 font-display text-2xl font-semibold text-ink-900 dark:text-white">
            {summary.WEEKLY_OFF}
          </p>

          <p className="mt-1 text-xs text-ink-400">
            Employees marked weekly off today
          </p>
        </div>
      </div>
    </div>
  );
}
