import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { requireHQ, requirePay } from "../utils/http.js";
import {
  downloadPayslip,
  exportPayroll,
  generatePayslips,
  getPayAccounts,
  getPayslips,
  getSalaries,
  getToPay,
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

// HQ and Accounts. Accounts can only read, and mark salaries as paid.
router.get("/to-pay", requirePay, getToPay);
router.get("/accounts", requirePay, getPayAccounts);
router.get("/export", requirePay, exportPayroll);
router.post("/status", requirePay, setPayslipStatus);

// HQ only
router.get("/salaries", requireHQ, getSalaries);
router.put("/salaries/:employeeId", requireHQ, saveSalary);
router.put("/accounts/:employeeId", requireHQ, savePayAccount);
router.post("/generate", requireHQ, generatePayslips);
router.patch("/:id", requireHQ, updatePayslip);

export default router;
