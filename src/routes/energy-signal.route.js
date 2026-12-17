import express from "express";
import {
  getMyEnergySignals,
  getEnergySignalById,
  deleteEnergySignal,
  deleteAllMyEnergySignals,
  createEnergySignal,
} from "../controllers/energy-signal.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Protected routes
router.get("/", authenticate, getMyEnergySignals);
router.post("/", authenticate, createEnergySignal);
router.get("/:id", authenticate, getEnergySignalById);
router.delete("/:id", authenticate, deleteEnergySignal);
router.delete("/", authenticate, deleteAllMyEnergySignals);

export default router;
