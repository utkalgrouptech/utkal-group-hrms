import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import taskUpload from "../config/taskUpload.js";
import {
  addAttachment,
  createTask,
  delegateTask,
  deleteTask,
  downloadAttachment,
  getTasks,
  removeAttachment,
  updateTask,
} from "../controllers/taskController.js";

const router = express.Router();

router.use(authMiddleware);
router.get("/", getTasks);
router.post("/", createTask);
router.patch("/:id", updateTask);
router.delete("/:id", deleteTask);
router.post("/:id/delegate", delegateTask);
router.post("/:id/attachments", taskUpload.single("file"), addAttachment);
router.get("/:id/attachments/:attachmentId", downloadAttachment);
router.delete("/:id/attachments/:attachmentId", removeAttachment);

export default router;
