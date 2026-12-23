import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  forbiddenResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import { parsePagination, pageMeta } from "../utils/pagination.util.js";
import { sendPushToUsers } from "../utils/push.util.js";
import { auditLog } from "../utils/audit.util.js";
import { isNonEmptyString } from "../utils/validators.util.js";
import { NotificationTarget } from "@prisma/client";

/**
 * Get all my notifications (user perspective) — paginated, with unread count
 */
export const getMyNotifications = async (req, res) => {
  try {
    const pg = parsePagination(req.query);
    const where = { userId: req.userId };
    const [notifications, total, unread] = await Promise.all([
      prisma.userNotification.findMany({
        where,
        select: {
          id: true,
          isRead: true,
          deliveredAt: true,
          notification: { select: { id: true, title: true, message: true, createdAt: true, targetType: true, userType: true } },
        },
        orderBy: { deliveredAt: "desc" },
        skip: pg.skip,
        take: pg.take,
      }),
      prisma.userNotification.count({ where }),
      prisma.userNotification.count({ where: { ...where, isRead: false } }),
    ]);
    return res.status(200).json({
      success: true,
      message: "Notifications fetched successfully",
      data: notifications,
      meta: { ...pageMeta(pg, total), unread },
    });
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
    const userNotification = await prisma.userNotification.findUnique({ where: { id: req.params.id } });
    if (!userNotification) return notFoundResponse(res, "Notification not found");
    if (userNotification.userId !== req.userId) return forbiddenResponse(res, "You cannot modify this notification");

    const updated = await prisma.userNotification.update({ where: { id: userNotification.id }, data: { isRead: true } });
    return successResponse(res, updated, "Notification marked as read");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to mark notification as read");
  }
};

export const markAllAsRead = async (req, res) => {
  try {
    const r = await prisma.userNotification.updateMany({ where: { userId: req.userId, isRead: false }, data: { isRead: true } });
    return successResponse(res, { updated: r.count }, "All notifications marked as read");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to mark notifications as read");
  }
};

/**
 * Admin: send a notification (stored in-app AND pushed to devices)
 */
export const sendNotification = async (req, res) => {
  try {
    const { title, message, targetType, subscriptionTierId, userType, userIds } = req.body || {};

    const errors = [];
    if (!isNonEmptyString(title, 120)) errors.push({ field: "title", message: "Title is required (max 120 characters)" });
    if (!isNonEmptyString(message, 1000)) errors.push({ field: "message", message: "Message is required (max 1000 characters)" });
    if (!Object.values(NotificationTarget).includes(targetType))
      errors.push({ field: "targetType", message: `Target type must be one of: ${Object.values(NotificationTarget).join(", ")}` });
    if (targetType === "SUBSCRIPTION_TIER" && !subscriptionTierId)
      errors.push({ field: "subscriptionTierId", message: "subscriptionTierId is required for SUBSCRIPTION_TIER" });
    if (targetType === "USER_TYPE" && !userType) errors.push({ field: "userType", message: "userType is required for USER_TYPE" });
    if (userIds !== undefined && !Array.isArray(userIds)) errors.push({ field: "userIds", message: "userIds must be an array" });
    if (errors.length) return validationErrorResponse(res, errors);

    let where = { status: "ACTIVE" };
    if (Array.isArray(userIds) && userIds.length) where = { ...where, id: { in: userIds.filter((i) => typeof i === "string").slice(0, 10000) } };
    else if (targetType === "SUBSCRIPTION_TIER") where = { ...where, subscription: { planId: subscriptionTierId, planStatus: "ACTIVE" } };
    else if (targetType === "USER_TYPE") where = { ...where, profile: { personalityType: userType } };

    const recipients = await prisma.user.findMany({ where, select: { id: true } });

    const notification = await prisma.notification.create({
      data: {
        title: title.trim(),
        message: message.trim(),
        targetType,
        subscriptionTierId: targetType === "SUBSCRIPTION_TIER" ? subscriptionTierId : null,
        userType: targetType === "USER_TYPE" ? userType : null,
        adminId: req.adminId,
      },
      select: { id: true, title: true, message: true, createdAt: true, targetType: true },
    });

    for (let i = 0; i < recipients.length; i += 5000) {
      await prisma.userNotification.createMany({
        data: recipients.slice(i, i + 5000).map((u) => ({ userId: u.id, notificationId: notification.id })),
        skipDuplicates: true,
      });
    }

    // Push in the background (large audiences must not block the admin's request)
    const ids = recipients.map((u) => u.id);
    setImmediate(async () => {
      for (let i = 0; i < ids.length; i += 500) {
        await sendPushToUsers(ids.slice(i, i + 500), { title: notification.title, body: notification.message, data: { event: "admin_notification", notificationId: notification.id } });
      }
    });

    auditLog(req, "NOTIFICATION_SENT", `${targetType}: "${notification.title}" → ${recipients.length} users`);
    return successResponse(res, { notification, recipients: recipients.length }, "Notification sent successfully", 201);
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to send notification");
  }
};

/**
 * Admin: list notifications sent by the team (system events are excluded)
 */
export const getAllNotifications = async (req, res) => {
  try {
    const pg = parsePagination(req.query);
    // userType is NULL for team broadcasts; plain NOT(...) would drop NULLs in SQL
    const where = { OR: [{ userType: null }, { NOT: { userType: { startsWith: "system:" } } }] };
    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where,
        select: {
          id: true,
          title: true,
          message: true,
          createdAt: true,
          targetType: true,
          subscriptionTier: { select: { id: true, name: true } },
          admin: { select: { id: true, fullName: true } },
          _count: { select: { recipients: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: pg.skip,
        take: pg.take,
      }),
      prisma.notification.count({ where }),
    ]);
    return res.status(200).json({ success: true, message: "Notifications fetched successfully", data: notifications, meta: pageMeta(pg, total) });
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch notifications");
  }
};
