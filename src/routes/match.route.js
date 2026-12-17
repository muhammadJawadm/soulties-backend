import express from "express";
import {
  getUserMatches,
  getMatchById,
  getCompatibilitySuggestions,
  generateMatches,
  connectWithResponse,
  revealCandidateProfile,
} from "../controllers/match.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Protected routes
router.get("/", authenticate, getUserMatches);
router.get("/reveal/:candidateId", authenticate, revealCandidateProfile);
router.get("/:matchId", authenticate, getMatchById);
router.get("/suggestions/list", authenticate, getCompatibilitySuggestions);
router.post("/generate", authenticate, generateMatches);
router.post("/connect", authenticate, connectWithResponse);

export default router;
