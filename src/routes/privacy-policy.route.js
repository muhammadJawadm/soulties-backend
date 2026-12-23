import express from "express";
import {
  getPrivacyPolicy,
  createOrUpdatePrivacyPolicy,
} from "../controllers/privacy-policy.controller.js";
import { authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

router.get("/", getPrivacyPolicy);
router.post("/", authenticateAdmin(ROLES.CONTENT), createOrUpdatePrivacyPolicy);

export default router;
