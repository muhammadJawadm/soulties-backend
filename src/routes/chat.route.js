import express from "express";
import {
  sendMessage,
  getConversation,
  getConversations,
  getMyChats,
  deleteMessage,
  markConversationRead,
} from "../controllers/chat.controller.js";
import { authenticateUser } from "../middlewares/auth.middlewares.js";
import { requireVerified } from "../middlewares/verified.middleware.js";

const router = express.Router();

router.post("/", authenticateUser, requireVerified, sendMessage);
router.get("/", authenticateUser, getMyChats);
router.get("/conversations", authenticateUser, getConversations);
router.patch("/:userId/read", authenticateUser, markConversationRead);
router.get("/:userId", authenticateUser, getConversation);
router.delete("/:id", authenticateUser, deleteMessage);

export default router;
