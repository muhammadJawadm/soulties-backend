import express from "express";
import {
  adminLogin,
  refreshAdminToken,
  adminLogout,
  getCurrentAdmin,
  adminRegister,
} from "../controllers/admin.auth.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Admin Auth
 *   description: Admin authentication endpoints
 */

router.post("/register", adminRegister);
router.post("/login", adminLogin);
router.post("/refresh", refreshAdminToken);
router.post("/logout", adminLogout);

// New route to get current admin
router.get("/me", authenticate, getCurrentAdmin);

export default router;
