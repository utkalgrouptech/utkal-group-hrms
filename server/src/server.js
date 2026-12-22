
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import connectDB from "./config/db.js";

import authRoutes from "./routes/authRoutes.js";
import employeeRoutes from "./routes/employeeRoutes.js";
import employeeCodeRoutes from "./routes/employeeCodeRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import leaveRoutes from "./routes/leaveRoutes.js";
import taskRoutes from "./routes/taskRoutes.js";
import payrollRoutes from "./routes/payrollRoutes.js";
import { ensureEmployeeCodeConfigs } from "./services/employeeCodeService.js";

dotenv.config();

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  })
);

app.use(express.json());

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/admins", adminRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/employee-code", employeeCodeRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/leaves", leaveRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/payroll", payrollRoutes);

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

// Start server after MongoDB connects
const startServer = async () => {
  try {
    await connectDB();
    await ensureEmployeeCodeConfigs();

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
