import express from "express";
import {
  getMatchingConfigAdmin,
  updateMatchingConfig,
  resetMatchingConfig,
  listPrompts,
  createPrompt,
  updatePrompt,
  deletePrompt,
} from "../controllers/admin-config.controller.js";
import { authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Matching weights: ADMIN only
router.get("/matching", authenticateAdmin(ROLES.SUPER), getMatchingConfigAdmin);
router.put("/matching", authenticateAdmin(ROLES.SUPER), updateMatchingConfig);
router.delete("/matching", authenticateAdmin(ROLES.SUPER), resetMatchingConfig);

// Weekly prompts: ADMIN + EDITOR
router.get("/prompts", authenticateAdmin(ROLES.CONTENT), listPrompts);
router.post("/prompts", authenticateAdmin(ROLES.CONTENT), createPrompt);
router.patch("/prompts/:id", authenticateAdmin(ROLES.CONTENT), updatePrompt);
router.delete("/prompts/:id", authenticateAdmin(ROLES.CONTENT), deletePrompt);

export default router;
