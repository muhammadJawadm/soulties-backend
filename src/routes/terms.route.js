import express from "express";
import {
  getTermsAndConditions,
  createOrUpdateTermsAndConditions,
} from "../controllers/terms.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public
router.get("/", getTermsAndConditions);

// Admin Protected
router.post("/", authenticate, createOrUpdateTermsAndConditions);

export default router;
