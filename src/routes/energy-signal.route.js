import express from "express";
import {
  getMyEnergySignals,
  getEnergySignalById,
  createEnergySignal,
  deleteEnergySignal,
  deleteAllMyEnergySignals,
  getSignalTypes,
} from "../controllers/energy-signal.controller.js";
import { authenticateUser } from "../middlewares/auth.middlewares.js";
import { requireVerified } from "../middlewares/verified.middleware.js";

const router = express.Router();

router.get("/", authenticateUser, getMyEnergySignals);
router.get("/types", authenticateUser, getSignalTypes);
router.post("/", authenticateUser, requireVerified, createEnergySignal);
router.get("/:id", authenticateUser, getEnergySignalById);
router.delete("/:id", authenticateUser, deleteEnergySignal);
router.delete("/", authenticateUser, deleteAllMyEnergySignals);

export default router;
