import express from "express";
import {
  generateAstrologicalProfile,
  getAstrologicalProfile,
  getAstroUpdates,
  getAstroEvents,
} from "../controllers/astrology.controller.js";
import { authenticateUser } from "../middlewares/auth.middlewares.js";

const router = express.Router();

router.post("/generate", authenticateUser, generateAstrologicalProfile);
router.get("/profile", authenticateUser, getAstrologicalProfile);
router.get("/updates", authenticateUser, getAstroUpdates);
router.get("/events", authenticateUser, getAstroEvents);

export default router;
