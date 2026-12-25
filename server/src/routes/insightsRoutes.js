import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { requireHQ } from "../utils/http.js";
import {
  accountInsights,
  employeeInsights,
  leaveInsights,
  payrollInsights,
  reportInsights,
  siteDayInsights,
  verificationInsights,
  weekInsights,
} from "../controllers/insightsController.js";

const router = express.Router();

// Figures for the cards and charts at the top of each page.
router.use(authMiddleware);
router.get("/employees", employeeInsights);
router.get("/attendance-week", weekInsights);
router.get("/reports", reportInsights);
router.get("/leaves", leaveInsights);
router.get("/verification", requireHQ, verificationInsights);
router.get("/site-day", requireHQ, siteDayInsights);
router.get("/payroll", requireHQ, payrollInsights);
router.get("/accounts", requireHQ, accountInsights);

export default router;
