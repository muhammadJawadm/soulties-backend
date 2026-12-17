import express from "express";
import {
  changeAdminPassword,
  createAdmin,
  deleteAdmin,
  getAllAdmins,
  getAuthAdminProfile,
  updateAdmin,
} from "../controllers/admin.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Protected routes
router.get("/", authenticate, getAllAdmins);
router.get("/me", authenticate, getAuthAdminProfile);
router.post("/", authenticate, createAdmin);
router.patch("/:id", authenticate, updateAdmin);
router.delete("/:id", authenticate, deleteAdmin);
router.post("/me/change-password", authenticate, changeAdminPassword);

export default router;
