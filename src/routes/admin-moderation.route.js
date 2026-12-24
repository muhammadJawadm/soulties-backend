import express from "express";
import {
  listReports,
  updateReport,
  setUserStatus,
  clearUserContent,
  listVerifications,
  reviewVerification,
  verifyEmails,
} from "../controllers/admin-moderation.controller.js";
import { authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();
const support = authenticateAdmin(ROLES.SUPPORT);

router.get("/reports", support, listReports);
router.patch("/reports/:id", support, updateReport);

router.post("/verify-email", support, verifyEmails);
router.patch("/users/:id/status", support, setUserStatus);
router.post("/users/:id/clear-content", support, clearUserContent);

router.get("/verifications", support, listVerifications);
router.patch("/verifications/:id", support, reviewVerification);

export default router;
