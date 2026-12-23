import express from "express";
import {
  getMyLifestyle,
  deleteMyLifestyle,
  deleteAllLifestyles,
} from "../controllers/lifestyle.controller.js";
import { authenticateUser, authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

router.get("/me", authenticateUser, getMyLifestyle);
router.delete("/me", authenticateUser, deleteMyLifestyle);
router.delete("/all", authenticateAdmin(ROLES.SUPER), deleteAllLifestyles);

export default router;
