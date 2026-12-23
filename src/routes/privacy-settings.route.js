import express from "express";
import {
  getMyPrivacySettings,
  updateMyPrivacySettings,
  deleteMyPrivacySettings,
  deleteAllPrivacySettings,
} from "../controllers/privacy-settings.controller.js";
import { authenticateUser, authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

router.get("/me", authenticateUser, getMyPrivacySettings);
router.patch("/me", authenticateUser, updateMyPrivacySettings);
router.delete("/me", authenticateUser, deleteMyPrivacySettings);
router.delete("/", authenticateAdmin(ROLES.SUPER), deleteAllPrivacySettings);

export default router;
