import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  forbiddenResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

/**
 * Get all my notifications (user perspective)
 */
export const getMyNotifications = async (req, res) => {
  try {
    const auth = req.user;

    const notifications = await prisma.userNotification.findMany({
      where: { userId: auth.id },
      select: {
        id: true,
        isRead: true,
        deliveredAt: true,
        notification: {
          select: {
            id: true,
            title: true,
            message: true,
            createdAt: true,
            targetType: true,
          },
        },
      },
      orderBy: { deliveredAt: "desc" },
    });

    return successResponse(
      res,
      notifications,
      "Notifications fetched successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch notifications");
  }
};

/**
 * Mark a notification as read (user perspective)
 */
export const markAsRead = async (req, res) => {
  try {
    const auth = req.user;
    const { id } = req.params;

    const userNotification = await prisma.userNotification.findUnique({
      where: { id },
    });

    if (!userNotification)
      return notFoundResponse(res, "Notification not found");
    if (userNotification.userId !== auth.userId)
      return forbiddenResponse(res, "You cannot modify this notification");

    const updated = await prisma.userNotification.update({
      where: { id },
      data: { isRead: true },
    });

    return successResponse(res, updated, "Notification marked as read");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to mark notification as read");
  }
};

/**
 * Admin: Send a notification
 */
export const sendNotification = async (req, res) => {
  try {
    const auth = req.user; // admin info
    const {
      title,
      message,
      targetType,
      subscriptionTierId,
      userType,
      userIds,
    } = req.body || {};

    const errors = [];
    if (!title) errors.push({ field: "title", message: "Title is required" });
    if (!message)
      errors.push({ field: "message", message: "Message is required" });
    if (!targetType)
      errors.push({ field: "targetType", message: "Target type is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    // 1. Create notification record
    const notification = await prisma.notification.create({
      data: {
        title,
        message,
        targetType,
        subscriptionTierId,
        userType,
        adminId: auth.adminId,
      },
      select: {
        id: true,
        title: true,
        message: true,
        createdAt: true,
        targetType: true,
      },
    });

    // 2. Resolve recipients based on target
    let recipients = [];

    if (targetType === "ALL_USERS") {
      recipients = await prisma.user.findMany({ select: { id: true } });
    } else if (targetType === "SUBSCRIPTION_TIER" && subscriptionTierId) {
      recipients = await prisma.user.findMany({
        where: { subscription: { planId: subscriptionTierId } },
        select: { id: true },
      });
    } else if (targetType === "USER_TYPE" && userType) {
      recipients = await prisma.user.findMany({
        where: { profile: { personalityType: userType } }, // example: adapt this condition
        select: { id: true },
      });
    } else if (userIds && Array.isArray(userIds)) {
      recipients = userIds.map((id) => ({ id }));
    }

    // 3. Insert UserNotification records
    if (recipients.length > 0) {
      await prisma.userNotification.createMany({
        data: recipients.map((u) => ({
          userId: u.id,
          notificationId: notification.id,
        })),
        skipDuplicates: true,
      });
    }

    return successResponse(
      res,
      { notification, recipients: recipients.length },
      "Notification sent successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to send notification");
  }
};

/**
 * Admin: Get all sent notifications
 */
export const getAllNotifications = async (_req, res) => {
  try {
    const notifications = await prisma.notification.findMany({
      select: {
        id: true,
        title: true,
        message: true,
        createdAt: true,
        targetType: true,
        subscriptionTier: { select: { id: true, name: true } },
        admin: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return successResponse(
      res,
      notifications,
      "Notifications fetched successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch notifications");
  }
};
