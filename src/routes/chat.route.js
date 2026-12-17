import express from "express";
import {
  sendMessage,
  getConversation,
  getMyChats,
  deleteMessage,
} from "../controllers/chat.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Protected routes
router.post("/", authenticate, sendMessage);
router.get("/", authenticate, getMyChats);
router.get("/:userId", authenticate, getConversation);
router.delete("/:id", authenticate, deleteMessage);

export default router;
