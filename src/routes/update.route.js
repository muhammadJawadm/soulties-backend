import express from "express";
import {
  getAllUpdates,
  getMyUpdates,
  createUpdate,
  updateUpdate,
  deleteUpdate,
} from "../controllers/update.controller.js";
import { authenticateUser, authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Signed-in users read their own horoscope updates
router.get("/me", authenticateUser, getMyUpdates);

// Content team manages horoscope content
router.get("/", authenticateAdmin(ROLES.CONTENT), getAllUpdates);
router.post("/", authenticateAdmin(ROLES.CONTENT), createUpdate);
router.patch("/:id", authenticateAdmin(ROLES.CONTENT), updateUpdate);
router.delete("/:id", authenticateAdmin(ROLES.CONTENT), deleteUpdate);

export default router;
