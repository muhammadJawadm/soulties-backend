import prisma from "../prisma/client.js";
import { sendPushToUsers } from "../utils/push.util.js";

/**
 * In-app notification (stored) + push. Used for matches, messages, horoscopes.
 * `targetType` reuses ALL_USERS semantics only for admin broadcasts; system events use USER_TYPE
 * with userType = event name so they remain distinguishable in the admin panel.
 */
export const notifyUser = async (userId, { title, message, event, data = {}, store = true }) => {
  if (store) try {
    const notification = await prisma.notification.create({
      data: { title, message, targetType: "USER_TYPE", userType: `system:${event}` },
      select: { id: true },
    });
    await prisma.userNotification.create({
      data: { userId, notificationId: notification.id },
    });
  } catch (err) {
    console.warn("[notify] could not store notification:", err.message);
  }
  return sendPushToUsers([userId], { title, body: message, data: { event, ...data } });
};
