import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { requireHQ } from "../utils/http.js";
import {
  assignDuties,
  copyWeek,
  downloadRoster,
  getSchedule,
  getShifts,
  removeShift,
  saveShift,
} from "../controllers/dutyController.js";

const router = express.Router();

router.use(authMiddleware);
router.get("/", getSchedule);
router.get("/pdf", downloadRoster);
router.post("/assign", assignDuties);
router.post("/copy-week", copyWeek);

router.get("/shifts", getShifts);
router.post("/shifts", requireHQ, saveShift);
router.put("/shifts/:id", requireHQ, saveShift);
router.delete("/shifts/:id", requireHQ, removeShift);

export default router;
