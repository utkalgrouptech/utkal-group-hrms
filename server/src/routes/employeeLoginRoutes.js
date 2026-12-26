import express from "express";
import { closeLogin, getLogin, giveLogin } from "../controllers/employeeLoginController.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(authMiddleware);
router.get("/:employee", getLogin);
router.post("/:employee", giveLogin);
router.delete("/:employee", closeLogin);

export default router;
