import prisma from "../prisma/client.js";

/**
 * Append-only interaction log (feeds engagement scoring now, ML later).
 * Fire-and-forget: it must never break or slow a request.
 */
export const EVENT = {
  PULL_SHOWN: "pull_shown",
  PROFILE_REVEALED: "profile_revealed",
  SIGNAL_SENT: "signal_sent",
  SIGNAL_ACKNOWLEDGED: "signal_acknowledged",
  CONNECTED: "connected",
  MESSAGE_SENT: "message_sent",
  UPDATE_VIEWED: "update_viewed",
  BLOCKED: "blocked",
  REPORTED: "reported",
  LOGIN: "login",
};

export const logEvent = (userId, type, { targetUserId = null, metadata = null } = {}) => {
  if (!userId) return;
  prisma.userEvent
    .create({ data: { userId, type, targetUserId, metadata: metadata ?? undefined } })
    .catch((err) => console.warn("[events] failed to log", type, err.message));
};
