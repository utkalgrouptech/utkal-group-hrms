import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { requireHQ, requirePay } from "../utils/http.js";
import {
  downloadSettlement,
  getExit,
  getExits,
  recordExit,
  setExitStatus,
  updateExit,
} from "../controllers/exitController.js";

const router = express.Router();

router.use(authMiddleware);

// HQ and Accounts, who can only mark a settlement as paid
router.post("/:id/status", requirePay, setExitStatus);
router.get("/:id/pdf", requirePay, downloadSettlement);

router.use(requireHQ);
router.get("/", getExits);
router.post("/", recordExit);
router.get("/:id", getExit);
router.patch("/:id", updateExit);

export default router;
