import prisma from "../prisma/client.js";
import { encryptText } from "../utils/crypto.util.js";
import { isBlockedBetween, areConnected } from "./match.service.js";
import { logEvent, EVENT } from "../utils/events.util.js";
import { notifyUser } from "./notify.service.js";
import { emitToUser } from "../sockets/index.js";

export const SIGNAL_TYPES = ["LIKE", "SONG", "WORD", "REFLECTION", "PROMPT_RESPONSE"];
const DAILY_SIGNAL_LIMIT = 30;

export class ConnectionError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const normType = (t) => {
  const up = String(t || "LIKE").trim().toUpperCase().replace(/[\s-]+/g, "_");
  return SIGNAL_TYPES.includes(up) ? up : null;
};

/**
 * An "energy signal" is the first move (a song, word, reflection, or the weekly-prompt answer).
 * When BOTH people have signalled each other, chat unlocks instantly:
 *   - both Match rows become CONNECTED
 *   - each person's signal is delivered as the first chat messages
 *   - both are notified
 * Returns { signal, connected }.
 */
export const sendEnergySignal = async (senderId, receiverId, { type, content } = {}) => {
  if (!receiverId || typeof receiverId !== "string") throw new ConnectionError("receiverId is required");
  if (receiverId === senderId) throw new ConnectionError("You cannot signal yourself");

  const signalType = normType(type);
  if (!signalType) throw new ConnectionError(`type must be one of: ${SIGNAL_TYPES.join(", ")}`);
  const text = typeof content === "string" ? content.trim() : "";
  if (signalType !== "LIKE" && !text) throw new ConnectionError("content is required for this signal type");
  if (text.length > 1000) throw new ConnectionError("content is too long (max 1000 characters)");

  const receiver = await prisma.user.findUnique({
    where: { id: receiverId },
    select: { id: true, status: true, isOnboarded: true },
  });
  if (!receiver || receiver.status !== "ACTIVE") throw new ConnectionError("User not found", 404);
  if (await isBlockedBetween(senderId, receiverId)) throw new ConnectionError("User not found", 404);

  const sentToday = await prisma.energySignal.count({
    where: { senderId, createdAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) } },
  });
  if (sentToday >= DAILY_SIGNAL_LIMIT) throw new ConnectionError("Daily signal limit reached, try again tomorrow", 429);

  if (await areConnected(senderId, receiverId)) throw new ConnectionError("You are already connected — say hello in chat", 409);

  const duplicate = await prisma.energySignal.findFirst({
    where: { senderId, receiverId, type: signalType },
    select: { id: true },
  });
  if (duplicate) throw new ConnectionError("Signal already sent", 409);

  const suggestion = await prisma.compatibilitySuggestion.findUnique({
    where: { userId_suggestedUserId: { userId: senderId, suggestedUserId: receiverId } },
    select: { percentage: true },
  });
  const score = suggestion?.percentage ?? 0;

  const signal = await prisma.energySignal.create({
    data: { senderId, receiverId, type: signalType, content: text },
  });
  await prisma.match.upsert({
    where: { userId_matchedUserId: { userId: senderId, matchedUserId: receiverId } },
    update: {},
    create: { userId: senderId, matchedUserId: receiverId, score, status: "PENDING", description: "Initiated via energy signal" },
  });
  logEvent(senderId, EVENT.SIGNAL_SENT, { targetUserId: receiverId, metadata: { type: signalType } });

  const reverse = await prisma.energySignal.findFirst({
    where: { senderId: receiverId, receiverId: senderId },
    orderBy: { createdAt: "asc" },
  });

  if (!reverse) {
    notifyUser(receiverId, {
      title: "Someone feels a pull toward you ✨",
      message: "You received an energy signal. Respond to unlock chat.",
      event: "energy_signal",
      data: { fromUserId: senderId },
    });
    return { signal, connected: false };
  }

  // Mutual → unlock chat
  const now = new Date();
  const first = reverse.createdAt <= signal.createdAt ? reverse : signal;
  const second = first === reverse ? signal : reverse;
  const seed = [first, second]
    .filter((s) => s.content)
    .map((s, i) => ({
      senderId: s.senderId,
      receiverId: s.receiverId,
      message: encryptText(s.content),
      timestamp: new Date(now.getTime() + i),
    }));

  await prisma.$transaction([
    prisma.match.upsert({
      where: { userId_matchedUserId: { userId: senderId, matchedUserId: receiverId } },
      update: { status: "CONNECTED", connectedAt: now, score: score || undefined },
      create: { userId: senderId, matchedUserId: receiverId, score, status: "CONNECTED", connectedAt: now },
    }),
    prisma.match.upsert({
      where: { userId_matchedUserId: { userId: receiverId, matchedUserId: senderId } },
      update: { status: "CONNECTED", connectedAt: now, score: score || undefined },
      create: { userId: receiverId, matchedUserId: senderId, score, status: "CONNECTED", connectedAt: now },
    }),
    prisma.energySignal.updateMany({
      where: { id: { in: [signal.id, reverse.id] } },
      data: { acknowledged: true },
    }),
    ...(seed.length ? [prisma.chat.createMany({ data: seed })] : []),
  ]);

  logEvent(senderId, EVENT.CONNECTED, { targetUserId: receiverId });
  logEvent(receiverId, EVENT.CONNECTED, { targetUserId: senderId });
  for (const [uid, other] of [[senderId, receiverId], [receiverId, senderId]]) {
    emitToUser(uid, "match:connected", { userId: other });
    notifyUser(uid, {
      title: "It's a match! 💫",
      message: "You both reached out — chat is now unlocked.",
      event: "new_match",
      data: { userId: other },
    });
  }
  return { signal, connected: true };
};
