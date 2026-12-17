import express from "express";
import {
  getAllUpdates,
  getMyUpdates,
  createUpdate,
  updateUpdate,
  deleteUpdate,
} from "../controllers/update.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public
router.get("/", getAllUpdates);

// User protected
router.get("/me", authenticate, getMyUpdates);
router.post("/", authenticate, createUpdate);
router.patch("/:id", authenticate, updateUpdate);
router.delete("/:id", authenticate, deleteUpdate);

export default router;
