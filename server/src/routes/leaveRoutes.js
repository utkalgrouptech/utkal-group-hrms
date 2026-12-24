import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { requireHQ } from "../utils/http.js";
import {
  cancelLeave,
  createLeave,
  getLeaveBalances,
  getLeaves,
  reviewLeave,
} from "../controllers/leaveController.js";

const router = express.Router();

router.use(authMiddleware);
router.get("/", getLeaves);
router.get("/balances", getLeaveBalances);
router.post("/", createLeave);
router.patch("/:id/review", requireHQ, reviewLeave);
router.patch("/:id/cancel", cancelLeave);

export default router;
