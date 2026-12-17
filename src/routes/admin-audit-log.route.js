import express from "express";
import {
  getAllAuditLogs,
  getAuditLogById,
  deleteAuditLog,
  deleteAllAuditLogs,
} from "../controllers/admin-audit-log.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: AuditLogs
 *   description: Admin audit logs management
 */

// Protected
router.get("/", authenticate, getAllAuditLogs); 
router.get("/:id", authenticate, getAuditLogById);
router.delete("/:id", authenticate, deleteAuditLog);
router.delete("/", authenticate, deleteAllAuditLogs);

export default router;
