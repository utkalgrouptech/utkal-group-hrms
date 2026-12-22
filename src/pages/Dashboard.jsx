
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";
import { companyName } from "../data/companies";
import StatCard from "../components/ui/StatCard";
import Notice from "../components/ui/Notice";
import Icon from "../components/ui/Icon";
import DepartmentPieChart, { sliceColor } from "../components/charts/DepartmentPieChart";
import plantPhoto from "../assets/brochure-plant.webp";

const getToday = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const STATUS_ITEMS = [
  { key: "PRESENT", label: "Present", bar: "bg-accent-green" },
  { key: "ABSENT", label: "Absent", bar: "bg-red-600" },
  { key: "HALF_DAY", label: "Half Day", bar: "bg-accent-orange" },
  { key: "LEAVE", label: "On Leave", bar: "bg-brand-500 dark:bg-brand-400" },
  { key: "WEEKLY_OFF", label: "Weekly Off", bar: "bg-ink-400" },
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

    return Object.entries(counts)
      .map(([company, count]) => ({
        department: companyName(company),
        count,
      }))
      .sort((a, b) => b.count - a.count);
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
    <div className="space-y-8">
      {/* Welcome banner: navy band, orange stripe and angled photo from the brochure */}
      <section className="relative isolate overflow-hidden rounded-2xl bg-brand-700 bg-brand-gradient text-white shadow-lift">
        <div
          aria-hidden="true"
          className="absolute inset-y-0 right-0 -z-10 hidden w-1/2 bg-accent-orange [clip-path:polygon(96px_0,100%_0,100%_100%,0_100%)] md:block"
        />
        <img
          src={plantPhoto}
          alt=""
          className="absolute inset-y-0 right-0 -z-10 hidden h-full w-[calc(50%-14px)] object-cover object-[50%_60%] [clip-path:polygon(96px_0,100%_0,100%_100%,0_100%)] md:block"
        />

        <div className="px-6 py-8 md:w-1/2 md:py-10 lg:px-8">
          <p className="text-sm text-white/80">{formattedDate}</p>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Welcome back, {user?.name || "User"}
          </h1>
          <p className="mt-2 text-sm text-white/80">
            {pendingAttendance > 0
              ? `${pendingAttendance} ${pendingAttendance === 1 ? "employee still needs" : "employees still need"} attendance marked for today.`
              : employees.length > 0
                ? "Attendance is complete for today."
                : "Approved employees and their attendance will appear here."}
          </p>

          <button
            type="button"
            onClick={loadDashboard}
            disabled={refreshing}
            className="btn mt-5 bg-white text-brand-700 hover:bg-brand-50 focus-visible:ring-white focus-visible:ring-offset-brand-700"
          >
            <Icon name="refresh" size={16} className={refreshing ? "animate-spin" : ""} />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </section>

      {/* Error Message */}
      {error && (
        <Notice>
          <p className="font-medium">Dashboard data could not be loaded.</p>
          <p className="mt-1">{error}</p>
          <button
            type="button"
            onClick={loadDashboard}
            className="mt-2 font-semibold underline"
          >
            Try again
          </button>
        </Notice>
      )}

      {/* Employee Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Employees"
          value={employees.length}
          icon="users"
          description="Active and approved employees"
        />

        <StatCard
          label="Present Today"
          value={summary.PRESENT}
          icon="check"
          description="Attendance marked present"
          accent="green"
        />

        <StatCard
          label="Absent Today"
          value={summary.ABSENT}
          icon="x"
          description="Attendance marked absent"
          accent="red"
        />

        <StatCard
          label="Pending Attendance"
          value={pendingAttendance}
          icon="clock"
          description="Attendance not yet marked"
          accent="orange"
        />
      </div>

      {/* HQ Employee Verification Statistics */}
      {isHQ && (
        <section>
          <h2 className="font-display text-lg font-semibold text-brand-700 dark:text-white">
            Employee Document Verification
          </h2>

          <p className="mb-4 mt-1 text-sm text-ink-500 dark:text-ink-300">
            Joining applications and document review overview
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: "Pending Verifications",
                value: verificationStats.pendingVerifications,
                description: "Applications awaiting HQ verification",
                icon: "send",
                accent: "orange",
              },
              {
                label: "Documents to Review",
                value: verificationStats.documentsToReview,
                description: "Uploaded documents awaiting review",
                icon: "file",
                accent: "blue",
              },
              {
                label: "Rejected Documents",
                value: verificationStats.rejectedDocuments,
                description: "Documents requiring correction",
                icon: "alert",
                accent: "red",
              },
              {
                label: "Recently Verified",
                value: verificationStats.recentlyVerified,
                description: "Applications verified in last 7 days",
                icon: "clipboard-check",
                accent: "green",
              },
            ].map((item) => (
              <StatCard
                key={item.label}
                {...item}
                onClick={() => navigate("/document-verification")}
              />
            ))}
          </div>
        </section>
      )}

      {/* Attendance Overview */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="card p-6 lg:col-span-2">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="card-title">Today's Attendance Overview</h2>
              <p className="mt-1 text-xs text-ink-500 dark:text-ink-300">
                Share of the attendance marked today
              </p>
            </div>

            <span className="badge bg-brand-50 !py-1 text-brand-700 dark:bg-ink-800 dark:text-ink-100">
              {summary.total} {summary.total === 1 ? "Record" : "Records"}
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
                    <span className="flex items-center gap-2 text-ink-600 dark:text-ink-200">
                      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${item.bar}`} />
                      {item.label}
                    </span>

                    <span className="font-semibold tabular-nums text-ink-900 dark:text-white">
                      {count}

                      <span className="ml-2 inline-block w-9 text-right text-xs font-normal text-ink-400">
                        {percentage}%
                      </span>
                    </span>
                  </div>

                  <div className="h-2.5 overflow-hidden rounded-full bg-ink-100 dark:bg-ink-800">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${item.bar}`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-ink-100 pt-4 text-sm dark:border-ink-800">
            <span className="text-ink-500 dark:text-ink-300">
              Attendance not marked
            </span>

            <span className="font-semibold text-orange-700 dark:text-orange-400">
              {pendingAttendance} Pending
            </span>
          </div>
        </section>

        {/* Company Distribution */}
        <section className="card p-6">
          <h2 className="card-title">Employees by Company</h2>

          <p className="mb-4 mt-1 text-xs text-ink-500 dark:text-ink-300">
            Workforce distribution
          </p>

          <DepartmentPieChart data={companyData} />

          {companyData.length > 0 && (
            <ul className="mt-4 max-h-56 space-y-2.5 overflow-y-auto">
              {companyData.map((item, index) => (
                <li
                  key={item.department}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2 text-ink-600 dark:text-ink-200">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: sliceColor(index, companyData.length) }}
                    />
                    <span className="truncate">{item.department}</span>
                  </span>

                  <span className="font-semibold tabular-nums text-ink-900 dark:text-white">
                    {item.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Additional Attendance Information */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard
          label="Employees on Leave"
          value={summary.LEAVE}
          icon="calendar"
          description="Based on today's attendance records"
        />

        <StatCard
          label="Weekly Off"
          value={summary.WEEKLY_OFF}
          icon="sun"
          description="Employees marked weekly off today"
        />
      </div>
    </div>
  );
}
