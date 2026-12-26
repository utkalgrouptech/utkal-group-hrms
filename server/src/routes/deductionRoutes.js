import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { requireHQ } from "../utils/http.js";
import {
  addDeduction,
  cancelDeduction,
  getDeductions,
  reviewDeduction,
} from "../controllers/deductionController.js";

const router = express.Router();

router.use(authMiddleware);
router.get("/", getDeductions);
router.post("/", addDeduction);
router.patch("/:id/review", requireHQ, reviewDeduction);
router.patch("/:id/cancel", cancelDeduction);

export default router;
