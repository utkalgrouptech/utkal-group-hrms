
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import connectDB from "./config/db.js";
import { HttpError } from "./utils/http.js";

import authRoutes from "./routes/authRoutes.js";
import employeeRoutes from "./routes/employeeRoutes.js";
import employeeCodeRoutes from "./routes/employeeCodeRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import employeeLoginRoutes from "./routes/employeeLoginRoutes.js";
import leaveRoutes from "./routes/leaveRoutes.js";
import meRoutes from "./routes/meRoutes.js";
import teamRoutes from "./routes/teamRoutes.js";
import machineRoutes, { iclockRoutes } from "./routes/machineRoutes.js";
import deductionRoutes from "./routes/deductionRoutes.js";
import dutyRoutes from "./routes/dutyRoutes.js";
import messageRoutes from "./routes/messageRoutes.js";
import overtimeRoutes from "./routes/overtimeRoutes.js";
import shareRoutes from "./routes/shareRoutes.js";
import taskRoutes from "./routes/taskRoutes.js";
import payrollRoutes from "./routes/payrollRoutes.js";
import policyRoutes from "./routes/policyRoutes.js";
import exitRoutes from "./routes/exitRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import insightsRoutes from "./routes/insightsRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import { ensureShifts } from "./models/Shift.js";
import { makeMonthlyDrafts } from "./services/payslipRun.js";
import { closeDueExits } from "./services/exitService.js";
import { ensureEmployeeCodeConfigs } from "./services/employeeCodeService.js";

dotenv.config();

const app = express();

// Caddy runs on the same server; this makes req.ip the visitor's address.
app.set("trust proxy", "loopback");

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  })
);

// Face and fingerprint machines send plain text to this fixed address.
app.use("/iclock", iclockRoutes);

app.use(express.json());

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/admins", adminRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/employee-code", employeeCodeRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/leaves", leaveRoutes);
app.use("/api/employee-logins", employeeLoginRoutes);
app.use("/api/me", meRoutes); // the employee's own page
app.use("/api/tasks", taskRoutes);
app.use("/api/team", teamRoutes);
app.use("/api/machines", machineRoutes);
app.use("/api/duties", dutyRoutes);
app.use("/api/overtime", overtimeRoutes);
app.use("/api/deductions", deductionRoutes);
app.use("/api/payroll", payrollRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/share", shareRoutes); // opened from a message, without a login
app.use("/api/policy", policyRoutes);
app.use("/api/exits", exitRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/insights", insightsRoutes);

// Basic API
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Utkal Group HRMS Backend API is running",
  });
});

// Health API
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    status: "OK",
    service: "Utkal Group HRMS API",
  });
});

// Errors raised before a controller runs, such as a file that is too large.
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error.code === "LIMIT_FILE_SIZE") {
    return res
      .status(400)
      .json({ success: false, message: "The file is too large. The limit is 5 MB." });
  }

  const status = error.status || (error.code?.startsWith?.("LIMIT_") ? 400 : 500);
  if (status >= 500) console.error(`${req.method} ${req.path} failed:`, error);
  return res.status(status).json({
    success: false,
    message:
      error instanceof HttpError
        ? error.message
        : status < 500
          ? "This request could not be read"
          : "Something went wrong on the server",
  });
});

// Start server after MongoDB connects
const startServer = async () => {
  try {
    await connectDB();
    await ensureEmployeeCodeConfigs();

    await ensureShifts();

    // Every hour: people who are leaving turn inactive after their last working
    // day, and last month's draft payslips are made once the month is over.
    const hourly = async () => {
      await closeDueExits().catch((error) => console.error("Closing exits failed:", error.message));
      await makeMonthlyDrafts().catch((error) => console.error("Making draft payslips failed:", error.message));
    };
    await hourly();
    setInterval(hourly, 60 * 60 * 1000);

    const PORT = process.env.PORT || 5000;

    app.listen(PORT, () => {
      console.log(`Utkal Group HRMS Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
