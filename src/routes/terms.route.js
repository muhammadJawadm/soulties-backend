import express from "express";
import {
  getTermsAndConditions,
  createOrUpdateTermsAndConditions,
} from "../controllers/terms.controller.js";
import { authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

router.get("/", getTermsAndConditions);
router.post("/", authenticateAdmin(ROLES.CONTENT), createOrUpdateTermsAndConditions);

export default router;
