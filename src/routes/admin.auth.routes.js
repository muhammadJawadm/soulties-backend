import express from "express";
import prisma from "../prisma/client.js";
import {
  adminLogin,
  refreshAdminToken,
  adminLogout,
  getCurrentAdmin,
  adminRegister,
} from "../controllers/admin.auth.controller.js";
import { authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

/**
 * Registering an admin is only open while NO admin exists (first-run bootstrap).
 * After that only a signed-in ADMIN may create more admins.
 */
const bootstrapOrSuperAdmin = async (req, res, next) => {
  try {
    if ((await prisma.admin.count()) === 0) return next();
    return authenticateAdmin(ROLES.SUPER)(req, res, next);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Registration unavailable" });
  }
};

router.post("/register", bootstrapOrSuperAdmin, adminRegister);
router.post("/login", adminLogin);
router.post("/refresh", refreshAdminToken);
router.post("/logout", adminLogout);
router.get("/me", authenticateAdmin(ROLES.ANY), getCurrentAdmin);

export default router;
