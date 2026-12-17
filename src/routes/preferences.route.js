import express from "express";
import {
  getMyPreferences,
  deleteMyPreferences,
  deleteAllPreferences,
} from "../controllers/preferences.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Protected
router.get("/me", authenticate, getMyPreferences);
router.delete("/me", authenticate, deleteMyPreferences);

// Admin only
router.delete("/", authenticate, deleteAllPreferences);

export default router;
