import express from "express";
import {
  getMyPreferences,
  updateMyPreferences,
  deleteMyPreferences,
  deleteAllPreferences,
} from "../controllers/preferences.controller.js";
import { authenticateUser, authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

router.get("/me", authenticateUser, getMyPreferences);
router.patch("/me", authenticateUser, updateMyPreferences);
router.delete("/me", authenticateUser, deleteMyPreferences);
router.delete("/", authenticateAdmin(ROLES.SUPER), deleteAllPreferences);

export default router;
