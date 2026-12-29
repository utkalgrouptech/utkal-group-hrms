import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { getTeam, setManager } from "../controllers/teamController.js";

const router = express.Router();

router.use(authMiddleware);
router.get("/", getTeam);
router.patch("/:id", setManager);

export default router;
