import express from "express";
import {
  getMyNotifications,
  markAsRead,
  markAllAsRead,
  sendNotification,
  getAllNotifications,
} from "../controllers/notification.controller.js";
import { authenticateUser, authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// User
router.get("/me", authenticateUser, getMyNotifications);
router.patch("/me/read-all", authenticateUser, markAllAsRead);
router.patch("/me/:id/read", authenticateUser, markAsRead);

// Admin (content team)
router.post("/", authenticateAdmin(ROLES.CONTENT), sendNotification);
router.get("/", authenticateAdmin(ROLES.CONTENT), getAllNotifications);

export default router;
