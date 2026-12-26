import express from "express";
import { openPayslip } from "../controllers/messageController.js";

const router = express.Router();

router.get("/payslip/:token", openPayslip);

export default router;
