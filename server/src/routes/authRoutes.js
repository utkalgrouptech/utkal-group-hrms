
import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import {
  registerSuperAdmin,
  loginAdmin,
  changeOwnPassword,
} from "../controllers/authController.js";
import { loginLimiter } from "../middleware/loginLimiter.js";

const router = express.Router();

router.post("/register", registerSuperAdmin);
router.post("/login", loginLimiter, loginAdmin);

// The limiter counts by email, so give it the signed-in one.
router.post(
  "/change-password",
  authMiddleware,
  (req, res, next) => {
    req.body = { ...req.body, email: req.admin.email };
    next();
  },
  loginLimiter,
  changeOwnPassword
);

router.get("/profile", authMiddleware, (req, res) => {
  res.status(200).json({
    success: true,
    message: "Authenticated successfully",
    admin: req.admin,
  });
});

export default router;
