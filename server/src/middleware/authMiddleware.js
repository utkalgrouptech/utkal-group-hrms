import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import Admin from "../models/Admin.js";
import { accountsMayUse } from "./accountsAccess.js";

const authMiddleware = async (req, res, next) => {
  try {
    // Get token from Authorization header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required. Please login.",
      });
    }

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

// Validate admin ID from token
if (!decoded.id || !mongoose.isValidObjectId(decoded.id)) {
  return res.status(401).json({
    success: false,
    message: "Invalid authentication token.",
  });
}

// Find admin account
const admin = await Admin.findById(decoded.id).select("-password");

    if (!admin || !admin.isActive) {
      return res.status(401).json({
        success: false,
        message: "Invalid or inactive account.",
      });
    }

    // The password was changed or the account disabled after this login
    if ((decoded.v || 0) !== admin.tokenVersion) {
      return res.status(401).json({
        success: false,
        message: "You have been signed out. Please sign in again.",
      });
    }

    // Attach admin details to request
    req.admin = admin;

    if (admin.role === "ACCOUNTS" && !accountsMayUse(req)) {
      return res.status(403).json({
        success: false,
        message: "Accounts logins cannot use this part of the HRMS",
      });
    }

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Your session has ended. Please sign in again.",
    });
  }
};

export default authMiddleware;
