import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { requireHQ } from "../utils/http.js";
import {
  addOvertime,
  downloadSheet,
  getOvertime,
  removeOvertime,
  reviewOvertime,
} from "../controllers/overtimeController.js";

const router = express.Router();

router.use(authMiddleware);
router.get("/", getOvertime);
router.get("/pdf", downloadSheet);
router.post("/", addOvertime);
router.post("/review", requireHQ, reviewOvertime);
router.delete("/:id", removeOvertime);

export default router;
