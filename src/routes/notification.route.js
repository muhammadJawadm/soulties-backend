import express from "express";
import {
  getMyNotifications,
  markAsRead,
  sendNotification,
  getAllNotifications,
} from "../controllers/notification.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// User (protected)
router.get("/me", authenticate, getMyNotifications);
router.patch("/me/:id/read", authenticate, markAsRead);

// Admin (protected)
router.post("/", authenticate, sendNotification);
router.get("/", authenticate, getAllNotifications);

export default router;
