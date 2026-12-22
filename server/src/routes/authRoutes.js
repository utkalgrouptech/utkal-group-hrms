
import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import {
  registerSuperAdmin,
  loginAdmin,
} from "../controllers/authController.js";

const router = express.Router();

router.post("/register", registerSuperAdmin);
router.post("/login", loginAdmin);

router.get("/profile", authMiddleware, (req, res) => {
  res.status(200).json({
    success: true,
    message: "Authenticated successfully",
    admin: req.admin,
  });
});

export default router;
