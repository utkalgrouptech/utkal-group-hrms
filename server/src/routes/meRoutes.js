import express from "express";
import {
  askLeave,
  changePassword,
  downloadMyPayslip,
  getHome,
  getMe,
  ownPasswordFirst,
  signIn,
  withdrawLeave,
} from "../controllers/meController.js";
import employeeAuth from "../middleware/employeeAuth.js";
import { loginLimiter } from "../middleware/loginLimiter.js";

const router = express.Router();

// The limiter counts wrong passwords by `email`; here that is the employee ID.
const countBy = (read) => (req, res, next) => {
  req.body = { ...req.body, email: `employee ${String(read(req) || "").toUpperCase().replace(/\s+/g, "")}` };
  next();
};

router.post("/login", countBy((req) => req.body?.employeeId), loginLimiter, signIn);

router.use(employeeAuth);
router.get("/", getMe);
router.post("/password", countBy((req) => req.employee.employeeId), loginLimiter, changePassword);

router.use(ownPasswordFirst);
router.get("/home", getHome);
router.post("/leaves", askLeave);
router.patch("/leaves/:id/cancel", withdrawLeave);
router.get("/payslips/:id/pdf", downloadMyPayslip);

export default router;
