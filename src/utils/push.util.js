import prisma from "../prisma/client.js";

let admin;
const getFirebase = async () => {
  if (admin) return admin;
  if (!process.env.FIREBASE_PRIVATE_KEY) return null;
  admin = (await import("../config/firebase.js")).default;
  return admin;
};

/**
 * Sends a push notification to all of a user's registered devices.
 * Invalid/expired device tokens are cleaned up. Never throws.
 */
export const sendPushToUsers = async (userIds, { title, body, data = {} }) => {
  try {
    if (!userIds?.length) return { sent: 0 };
    const fb = await getFirebase();
    if (!fb) return { sent: 0, reason: "firebase-not-configured" };

    const devices = await prisma.deviceToken.findMany({
      where: { userId: { in: userIds } },
      select: { token: true },
    });
    if (!devices.length) return { sent: 0 };

    const stringData = Object.fromEntries(
      Object.entries(data).map(([k, v]) => [k, String(v)])
    );
    let sent = 0;
    const dead = [];
    // FCM multicast limit is 500 tokens per call
    for (let i = 0; i < devices.length; i += 500) {
      const batch = devices.slice(i, i + 500).map((d) => d.token);
      const res = await fb.messaging().sendEachForMulticast({
        tokens: batch,
        notification: { title, body },
        data: stringData,
      });
      sent += res.successCount;
      res.responses.forEach((r, idx) => {
        const code = r.error?.code;
        if (
          code === "messaging/registration-token-not-registered" ||
          code === "messaging/invalid-registration-token"
        )
          dead.push(batch[idx]);
      });
    }
    if (dead.length) await prisma.deviceToken.deleteMany({ where: { token: { in: dead } } });
    return { sent };
  } catch (err) {
    console.error("[push] failed:", err.message);
    return { sent: 0, error: true };
  }
};

