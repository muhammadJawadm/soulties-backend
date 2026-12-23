import express from "express";
import {
  changeAdminPassword,
  createAdmin,
  deleteAdmin,
  getAllAdmins,
  getAuthAdminProfile,
  updateAdmin,
} from "../controllers/admin.controller.js";
import { authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Any signed-in admin
router.get("/me", authenticateAdmin(ROLES.ANY), getAuthAdminProfile);
router.post("/me/change-password", authenticateAdmin(ROLES.ANY), changeAdminPassword);

// Admin management: ADMIN role only
router.get("/", authenticateAdmin(ROLES.SUPER), getAllAdmins);
router.post("/", authenticateAdmin(ROLES.SUPER), createAdmin);
router.patch("/:id", authenticateAdmin(ROLES.SUPER), updateAdmin);
router.delete("/:id", authenticateAdmin(ROLES.SUPER), deleteAdmin);

export default router;
