import upload from "../config/multer.js";
import express from "express";
import {
  createEmployee,
  getAllEmployees,
    getAttendanceRoster,
    getVerificationStats,
    deleteDraft,
    getEmployeeById,
    updateEmployee,
    deactivateEmployee,
    activateEmployee,
   submitEmployee,
    verifyEmployee,
    requestEmployeeCorrection,
    resubmitEmployee,
     approveEmployee,
      rejectEmployee,
      uploadEmployeeDocument,
      getEmployeeDocuments,
      downloadEmployeeDocument,
      previewEmployeeDocument,
      updateEmployeeDocumentStatus,
      updateJoiningChecklist,
      deleteEmployeeDocument,
      getEmployeeDocumentSummary,
       submitJoiningApplication,
         generateEmployeeJoiningKit,
         downloadEmployeeJoiningKit,
} from "../controllers/employeeController.js";
import {
  correctDetails,
  transferEmployee,
} from "../controllers/employmentController.js";
import authMiddleware from "../middleware/authMiddleware.js";
import employeeAccessMiddleware from "../middleware/employeeAccessMiddleware.js";
import { requireHQ } from "../utils/http.js";

const router = express.Router();

router.use(authMiddleware, employeeAccessMiddleware);

// Create employee
router.post("/", createEmployee);

// Get all employees
router.get("/", getAllEmployees);

router.get("/attendance-roster", getAttendanceRoster);

router.get("/verification-stats", requireHQ, getVerificationStats);

router.get("/:id", getEmployeeById);

router.delete("/:id", deleteDraft);

router.put("/:id", updateEmployee);

// Changes after approval
router.patch("/:id/details", requireHQ, correctDetails);
router.post("/:id/transfer", requireHQ, transferEmployee);

router.patch("/:id/deactivate", deactivateEmployee);

router.patch("/:id/activate", activateEmployee);

router.patch("/:id/submit", submitEmployee);

router.patch("/:id/verify", verifyEmployee);

router.patch("/:id/request-correction", requestEmployeeCorrection);

router.patch("/:id/resubmit", resubmitEmployee);

router.patch("/:id/checklist", requireHQ, updateJoiningChecklist);

router.patch("/:id/approve", approveEmployee);

router.patch("/:id/reject", rejectEmployee);

router.post("/:id/documents", upload.single("document"), uploadEmployeeDocument);

router.get("/:id/documents", getEmployeeDocuments);

router.get("/:id/documents/:documentId/download", downloadEmployeeDocument);

router.get(
  "/:id/documents/:documentId/preview",
  previewEmployeeDocument
);

router.patch("/:id/documents/:documentId/status", updateEmployeeDocumentStatus);

router.delete("/:id/documents/:documentId", deleteEmployeeDocument);

router.get("/:id/documents/summary", getEmployeeDocumentSummary);

// Direct employee joining submission
router.post("/submit-joining", upload.array("documents", 20), submitJoiningApplication);
// Submit an existing Draft or Correction Required application
router.patch("/:id/submit-joining", upload.array("documents", 20), submitJoiningApplication);

router.get("/:id/joining-kit", downloadEmployeeJoiningKit);
router.post("/:id/generate-joining-kit", generateEmployeeJoiningKit);
export default router;
