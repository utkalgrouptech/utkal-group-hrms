import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { saveNumber, writeMessage } from "../controllers/messageController.js";

const router = express.Router();

router.use(authMiddleware);
router.post("/", writeMessage);
router.post("/number", saveNumber);

export default router;
