import express from "express";
import {
  getDashboardStats,
} from "../controllers/dashboard.controller.js";
import { authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

router.get("/stats", authenticateAdmin(ROLES.STAFF), getDashboardStats);

export default router;
