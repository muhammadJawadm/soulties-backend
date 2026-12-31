import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  forbiddenResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import { encryptText, decryptText } from "../utils/crypto.util.js";
import { areConnected, isBlockedBetween } from "../services/match.service.js";
import { notifyUser } from "../services/notify.service.js";
import { emitToUser } from "../sockets/index.js";
import { logEvent, EVENT } from "../utils/events.util.js";
import { parsePagination, pageMeta } from "../utils/pagination.util.js";
import { isNonEmptyString } from "../utils/validators.util.js";

const MAX_MESSAGE = 2000;

const personSelect = {
  id: true,
  profile: { select: { fullName: true, profileImage: true } },
};
const messageSelect = {
  id: true,
  message: true,
  timestamp: true,
  isRead: true,
  sender: { select: personSelect },
  receiver: { select: personSelect },
};
const present = (m) => ({ ...m, message: decryptText(m.message) });

/**
 * Send a new message — only between two connected (mutual energy signal) users
 */
export const sendMessage = async (req, res) => {
  try {
    const { receiverId, message } = req.body || {};
    const errors = [];
    if (!isNonEmptyString(receiverId, 64)) errors.push({ field: "receiverId", message: "Receiver ID is required" });
    if (!isNonEmptyString(message, MAX_MESSAGE))
      errors.push({ field: "message", message: `Message is required (max ${MAX_MESSAGE} characters)` });
    if (errors.length) return validationErrorResponse(res, errors);
    if (receiverId === req.userId) return errorResponse(res, "You cannot message yourself", 400);

    const receiver = await prisma.user.findUnique({ where: { id: receiverId }, select: { id: true, status: true } });
    if (!receiver || receiver.status !== "ACTIVE") return notFoundResponse(res, "Receiver not found");
    if (await isBlockedBetween(req.userId, receiverId)) return notFoundResponse(res, "Receiver not found");
    if (!(await areConnected(req.userId, receiverId)))
      return forbiddenResponse(res, "Chat unlocks once you have both sent each other an energy signal");

    const created = await prisma.chat.create({
      data: { senderId: req.userId, receiverId, message: encryptText(message.trim()) },
      select: messageSelect,
    });
    const payload = present(created);

    emitToUser(receiverId, "message:new", payload);
    notifyUser(receiverId, {
      title: "New message 💬",
      message: "You have a new message",
      event: "new_message",
      data: { fromUserId: req.userId },
      store: false,
    });
    logEvent(req.userId, EVENT.MESSAGE_SENT, { targetUserId: receiverId });

    return successResponse(res, payload, "Message sent successfully", 201);
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to send message");
  }
};

/**
 * Get conversation between authenticated user & another user
 * ?limit=100 (max 200)  ?before=<ISO timestamp> for older pages. Marks incoming messages as read.
 */
export const getConversation = async (req, res) => {
  try {
    const { userId } = req.params;
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 200);
    const before = req.query.before ? new Date(req.query.before) : null;

    if (await isBlockedBetween(req.userId, userId)) return notFoundResponse(res, "Conversation not found");

    const rows = await prisma.chat.findMany({
      where: {
        OR: [
          { senderId: req.userId, receiverId: userId },
          { senderId: userId, receiverId: req.userId },
        ],
        ...(before && !Number.isNaN(before.getTime()) && { timestamp: { lt: before } }),
      },
      orderBy: { timestamp: "desc" },
      take: limit,
      select: messageSelect,
    });
    rows.reverse();

    await prisma.chat.updateMany({
      where: { senderId: userId, receiverId: req.userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    return res.status(200).json({
      success: true,
      message: "Conversation fetched successfully",
      data: rows.map(present),
      meta: { hasMore: rows.length === limit },
    });
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch conversation");
  }
};

/**
 * Latest messages involving me (paginated, newest first)
 */
export const getMyChats = async (req, res) => {
  try {
    const pg = parsePagination(req.query);
    const where = { OR: [{ senderId: req.userId }, { receiverId: req.userId }] };
    const [rows, total] = await Promise.all([
      prisma.chat.findMany({ where, orderBy: { timestamp: "desc" }, skip: pg.skip, take: pg.take, select: messageSelect }),
      prisma.chat.count({ where }),
    ]);
    return res.status(200).json({ success: true, message: "Chats fetched successfully", data: rows.map(present), meta: pageMeta(pg, total) });
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch chats");
  }
};

/**
 * Inbox: one row per connected person with last message + unread count
 */
export const getConversations = async (req, res) => {
  try {
    const connections = await prisma.match.findMany({
      where: { userId: req.userId, status: "CONNECTED" },
      orderBy: { connectedAt: "desc" },
      take: 100,
      select: {
        matchedUserId: true,
        connectedAt: true,
        matchedUser: { select: { id: true, status: true, profile: { select: { fullName: true, profileImage: true } } } },
      },
    });
    const partnerIds = connections.map((c) => c.matchedUserId);
    const blocked = await prisma.block.findMany({
      where: { OR: [{ blockerId: req.userId, blockedId: { in: partnerIds } }, { blockedId: req.userId, blockerId: { in: partnerIds } }] },
      select: { blockerId: true, blockedId: true },
    });
    const blockedSet = new Set(blocked.flatMap((b) => [b.blockerId, b.blockedId]));

    const unread = await prisma.chat.groupBy({
      by: ["senderId"],
      where: { receiverId: req.userId, isRead: false, senderId: { in: partnerIds } },
      _count: { _all: true },
    });
    const unreadMap = new Map(unread.map((u) => [u.senderId, u._count._all]));

    const items = await Promise.all(
      connections
        .filter((c) => c.matchedUser.status === "ACTIVE" && !blockedSet.has(c.matchedUserId))
        .map(async (c) => {
          const last = await prisma.chat.findFirst({
            where: {
              OR: [
                { senderId: req.userId, receiverId: c.matchedUserId },
                { senderId: c.matchedUserId, receiverId: req.userId },
              ],
            },
            orderBy: { timestamp: "desc" },
            select: { id: true, message: true, timestamp: true, senderId: true },
          });
          return {
            user: c.matchedUser,
            connectedAt: c.connectedAt,
            unreadCount: unreadMap.get(c.matchedUserId) || 0,
            lastMessage: last ? { ...last, message: decryptText(last.message) } : null,
          };
        })
    );
    items.sort((a, b) => new Date(b.lastMessage?.timestamp ?? b.connectedAt ?? 0) - new Date(a.lastMessage?.timestamp ?? a.connectedAt ?? 0));
    return successResponse(res, items, "Conversations fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch conversations");
  }
};

/**
 * Mark everything from another user as read
 */
export const markConversationRead = async (req, res) => {
  try {
    const result = await prisma.chat.updateMany({
      where: { senderId: req.params.userId, receiverId: req.userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return successResponse(res, { updated: result.count }, "Marked as read");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to mark as read");
  }
};

/**
 * Delete a message (only the sender can delete)
 */
export const deleteMessage = async (req, res) => {
  try {
    const message = await prisma.chat.findUnique({ where: { id: req.params.id }, select: { id: true, senderId: true } });
    if (!message) return notFoundResponse(res, "Message not found");
    if (message.senderId !== req.userId) return forbiddenResponse(res, "You can only delete your own messages");
    await prisma.chat.delete({ where: { id: message.id } });
    return successResponse(res, null, "Message deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete message");
  }
};
