import express from "express";
import {
  getUserMatches,
  getMatchById,
  getCompatibilitySuggestions,
  generateMatches,
  connectWithResponse,
  revealCandidateProfile,
} from "../controllers/match.controller.js";
import { authenticateUser } from "../middlewares/auth.middlewares.js";
import { requireVerified } from "../middlewares/verified.middleware.js";

const router = express.Router();

router.get("/", authenticateUser, getUserMatches);
router.get("/suggestions/list", authenticateUser, getCompatibilitySuggestions);
router.get("/reveal/:candidateId", authenticateUser, revealCandidateProfile);
router.get("/:matchId", authenticateUser, getMatchById);
router.post("/generate", authenticateUser, generateMatches);
router.post("/connect", authenticateUser, requireVerified, connectWithResponse);

export default router;
