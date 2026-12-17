import express from "express";
import {
  getMyLifestyle,
  deleteMyLifestyle,
  deleteAllLifestyles,
} from "../controllers/lifestyle.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// User lifestyle
router.get("/me", authenticate, getMyLifestyle);
router.delete("/me", authenticate, deleteMyLifestyle);

// Admin route (can be restricted inside middleware/role check)
router.delete("/all", authenticate, deleteAllLifestyles);

export default router;
