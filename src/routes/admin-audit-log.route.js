import express from "express";
import {
  getAllAuditLogs,
  getAuditLogById,
} from "../controllers/admin-audit-log.controller.js";
import { authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Read-only: the audit trail cannot be deleted through the API
router.get("/", authenticateAdmin(ROLES.SUPER), getAllAuditLogs);
router.get("/:id", authenticateAdmin(ROLES.SUPER), getAuditLogById);

export default router;
