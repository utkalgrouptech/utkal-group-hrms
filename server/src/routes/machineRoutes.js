import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { requireHQ } from "../utils/http.js";
import {
  getMachines,
  greetMachine,
  importPunches,
  machineOptions,
  nothingToDo,
  receivePunches,
  removeMachine,
  saveMachine,
  setNumber,
} from "../controllers/machineController.js";

const anyText = express.text({ type: () => true, limit: "4mb" });

const router = express.Router();
router.use(authMiddleware);
router.get("/", getMachines);
router.post("/", requireHQ, saveMachine);
router.put("/:id", requireHQ, saveMachine);
router.delete("/:id", requireHQ, removeMachine);
router.post("/:id/number", setNumber);
router.post("/:id/import", anyText, importPunches);
export default router;

// The address machines call. Some add ".aspx" to it.
export const iclockRoutes = express.Router();
const paths = (name) => [`/${name}`, `/${name}.aspx`];
iclockRoutes.use(greetMachine);
iclockRoutes.get(paths("cdata"), machineOptions);
iclockRoutes.post(paths("cdata"), anyText, receivePunches);
iclockRoutes.get(paths("getrequest"), nothingToDo);
iclockRoutes.post(paths("devicecmd"), anyText, nothingToDo);
iclockRoutes.get(paths("ping"), nothingToDo);
