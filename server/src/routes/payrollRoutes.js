import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { requireHQ } from "../utils/http.js";
import {
  downloadPayslip,
  exportPayroll,
  generatePayslips,
  getPayAccounts,
  getPayslips,
  getSalaries,
  savePayAccount,
  saveSalary,
  setPayslipStatus,
  updatePayslip,
} from "../controllers/payrollController.js";

const router = express.Router();

router.use(authMiddleware);

// Site HR: finalized payslips for their own site only
router.get("/", getPayslips);
router.get("/:id/pdf", downloadPayslip);

// HQ only
router.get("/salaries", requireHQ, getSalaries);
router.put("/salaries/:employeeId", requireHQ, saveSalary);
router.get("/accounts", requireHQ, getPayAccounts);
router.put("/accounts/:employeeId", requireHQ, savePayAccount);
router.get("/export", requireHQ, exportPayroll);
router.post("/generate", requireHQ, generatePayslips);
router.post("/status", requireHQ, setPayslipStatus);
router.patch("/:id", requireHQ, updatePayslip);

export default router;
