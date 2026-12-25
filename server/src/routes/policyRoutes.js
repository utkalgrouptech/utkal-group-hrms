import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { requireHQ } from "../utils/http.js";
import {
  addHoliday,
  getHolidays,
  readPolicy,
  removeHoliday,
  savePolicy,
} from "../controllers/policyController.js";

const router = express.Router();

router.use(authMiddleware);
router.get("/", readPolicy);
router.put("/", requireHQ, savePolicy);
router.get("/holidays", getHolidays);
router.post("/holidays", requireHQ, addHoliday);
router.delete("/holidays/:id", requireHQ, removeHoliday);

export default router;
