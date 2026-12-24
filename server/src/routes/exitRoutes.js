import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { requireHQ } from "../utils/http.js";
import {
  downloadSettlement,
  getExit,
  getExits,
  recordExit,
  setExitStatus,
  updateExit,
} from "../controllers/exitController.js";

const router = express.Router();

router.use(authMiddleware, requireHQ);
router.get("/", getExits);
router.post("/", recordExit);
router.get("/:id", getExit);
router.patch("/:id", updateExit);
router.post("/:id/status", setExitStatus);
router.get("/:id/pdf", downloadSettlement);

export default router;
