import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import {
  getNotifications,
  saveNotificationPreferences,
} from "../controllers/notificationController.js";

const router = express.Router();

router.use(authMiddleware);
router.get("/", getNotifications);
router.put("/preferences", saveNotificationPreferences);

export default router;
