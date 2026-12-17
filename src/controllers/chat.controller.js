import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
  unauthorizedResponse,
} from "../utils/response.util.js";

/**
 * Send a new message
 */
export const sendMessage = async (req, res) => {
  console.log("send message response: ", req.body);
  try {
    const auth = req.user;
    const { receiverId, message } = req.body || {};
    const errors = [];
    if (!receiverId)
      errors.push({ field: "receiverId", message: "Receiver ID is required" });
    if (!message)
      errors.push({ field: "message", message: "Message content is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const receiver = await prisma.user.findUnique({
      where: { id: receiverId },
    });
    if (!receiver) return notFoundResponse(res, "Receiver not found");

    const chat = await prisma.chat.create({
      data: {
        message,
        sender: { connect: { id: auth.id } },
        receiver: { connect: { id: receiverId } },
      },
      select: {
        id: true,
        message: true,
        timestamp: true,
        sender: { select: { id: true } },
        receiver: { select: { id: true } },
      },
    });

    // Step 7: Formalize match if it was pending
    await prisma.match.updateMany({
      where: {
        OR: [
          { userId: auth.id, matchedUserId: receiverId, status: "PENDING" },
          { userId: receiverId, matchedUserId: auth.id, status: "PENDING" },
        ],
      },
      data: { status: "CONNECTED" },
    });

    return successResponse(res, chat, "Message sent successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to send message");
  }
};

/**
 * Get conversation between authenticated user & another user
 */
export const getConversation = async (req, res) => {
  try {
    const auth = req.user;
    const { userId } = req.params;

    const conversation = await prisma.chat.findMany({
      where: {
        OR: [
          { senderId: auth.id, receiverId: userId },
          { senderId: userId, receiverId: auth.id },
        ],
      },
      orderBy: { timestamp: "asc" },
      select: {
        id: true,
        message: true,
        timestamp: true,
        sender: {
          select: {
            id: true, profile: {
              select: {
                fullName: true,
                profileImage: true
              }
            }
          }
        },
        receiver: {
          select: {
            id: true, profile: {
              select: {
                fullName: true,
                profileImage: true
              }
            }
          }
        },
      },
    });

    if (!conversation.length) return notFoundResponse(res, "No messages found");
    return successResponse(
      res,
      conversation,
      "Conversation fetched successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch conversation");
  }
};

/**
 * Get all conversations for authenticated user
 */
export const getMyChats = async (req, res) => {
  try {
    const auth = req.user;

    const chats = await prisma.chat.findMany({
      where: {
        OR: [{ senderId: auth.id }, { receiverId: auth.id }],
      },
      orderBy: { timestamp: "desc" },
      select: {
        id: true,
        message: true,
        timestamp: true,
        sender: {
          select: {
            id: true, profile: {
              select: {
                fullName: true,
                profileImage: true
              }
            }
          }
        },
        receiver: {
          select: {
            id: true, profile: {
              select: {
                fullName: true,
                profileImage: true
              }
            }
          }
        },
      },
    });

    return successResponse(res, chats, "Chats fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch chats");
  }
};

/**
 * Delete a message (only sender can delete)
 */
export const deleteMessage = async (req, res) => {
  try {
    const auth = req.user;
    const { id } = req.params;

    const message = await prisma.chat.findUnique({
      where: { id },
      select: { id: true, senderId: true },
    });

    if (!message) return notFoundResponse(res, "Message not found");
    if (message.senderId !== auth.userId)
      return unauthorizedResponse(res, "You can only delete your own messages");

    await prisma.chat.delete({ where: { id } });

    return successResponse(res, null, "Message deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete message");
  }
};
