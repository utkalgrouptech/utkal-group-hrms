
import express from "express";

import {
  initializeEmployeeCodeConfigs,
  getEmployeeCodeConfigs,
  updateEmployeeCodeConfig,
  updateEmployeeCodeConfigStatus,
} from "../controllers/employeeCodeController.js";

import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

// Initialize default configurations
router.post("/initialize", authMiddleware, initializeEmployeeCodeConfigs);

// Get all company configurations
router.get("/", authMiddleware, getEmployeeCodeConfigs);

// Update company code format and sequence
router.put("/:company", authMiddleware, updateEmployeeCodeConfig);

// Activate or deactivate code generation
router.patch("/:company/status", authMiddleware, updateEmployeeCodeConfigStatus);

export default router;
