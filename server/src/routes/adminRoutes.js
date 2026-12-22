
import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import {
  createAdmin,
  getAllAdmins,
    updateAdmin,
} from "../controllers/adminController.js";

const router = express.Router();

// Get all accounts (role-based access handled in controller)
router.get(
  "/",
  authMiddleware,
  getAllAdmins
);

// Create ADMIN or HR accounts
router.post(
  "/",
  authMiddleware,
  (req, res, next) => {
    if (!["SUPER_ADMIN", "ADMIN"].includes(req.admin?.role)) {
      return res.status(403).json({
        success: false,
        message: "Only Super Admin and HQ Admin can create accounts",
      });
    }

    next();
  },
  createAdmin
);
// Update an existing ADMIN or HR account
router.patch("/:id", authMiddleware, updateAdmin);
export default router;
