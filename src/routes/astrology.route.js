import express from "express";
import {
  generateAstrologicalProfile,
  getAstrologicalProfile,
  getAstroUpdates,
} from "../controllers/astrology.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Protected routes
router.post("/generate", authenticate, generateAstrologicalProfile);
router.get("/profile", authenticate, getAstrologicalProfile);
router.get("/updates", authenticate, getAstroUpdates);

export default router;
