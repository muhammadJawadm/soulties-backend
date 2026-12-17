import express from "express";
import { getDashboardStats } from "../controllers/dashboard.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Protected dashboard endpoint
router.get("/stats", authenticate, getDashboardStats);

export default router;
