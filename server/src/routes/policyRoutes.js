import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { requireHQ } from "../utils/http.js";
import { readPolicy, savePolicy } from "../controllers/policyController.js";

const router = express.Router();

router.use(authMiddleware);
router.get("/", readPolicy);
router.put("/", requireHQ, savePolicy);

export default router;
