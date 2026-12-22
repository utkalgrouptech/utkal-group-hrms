
import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";

import {
  markAttendance,
   markBulkAttendance,
  getAttendance,
  updateAttendance,
  getDailyAttendanceReport,
  getMonthlyAttendanceReport,
} from "../controllers/attendanceController.js";

const router = express.Router();

// All attendance routes require authentication.
router.use(authMiddleware);

// Mark attendance for an employee.
router.post("/", markAttendance);

router.post("/bulk", markBulkAttendance);

// Get attendance records with optional filters.
router.get("/", getAttendance);

// Edit an existing attendance record.
router.put("/:id", updateAttendance);

// Daily attendance report.
router.get("/reports/daily", getDailyAttendanceReport);

// Monthly attendance report.
router.get("/reports/monthly", getMonthlyAttendanceReport);

export default router;
