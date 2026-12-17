import express from "express";
import {
  getPrivacyPolicy,
  createOrUpdatePrivacyPolicy,
} from "../controllers/privacy-policy.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public
router.get("/", getPrivacyPolicy);

// Admin Protected
router.post("/", authenticate, createOrUpdatePrivacyPolicy);

export default router;
