import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import upload from "../config/multer.js";
import {
  cancelLeave,
  createLeave,
  downloadLeave,
  downloadProof,
  getLeaveBalances,
  getLeaves,
  reviewLeave,
  uploadProof,
} from "../controllers/leaveController.js";

const router = express.Router();

router.use(authMiddleware);
router.get("/", getLeaves);
router.get("/balances", getLeaveBalances);
router.post("/", createLeave);
router.patch("/:id/review", reviewLeave);
router.patch("/:id/cancel", cancelLeave);
router.get("/:id/pdf", downloadLeave);
router.get("/:id/proof", downloadProof);
router.post("/:id/proof", upload.single("proof"), uploadProof);

export default router;
