import express from "express";
import {
  getMyPrivacySettings,
  deleteMyPrivacySettings,
  deleteAllPrivacySettings,
} from "../controllers/privacy-settings.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Protected (user self)
router.get("/me", authenticate, getMyPrivacySettings);
router.delete("/me", authenticate, deleteMyPrivacySettings);

// Admin only (optional: add role-based check later)
router.delete("/", authenticate, deleteAllPrivacySettings);

export default router;
