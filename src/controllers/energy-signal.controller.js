import prisma from "../prisma/client.js";
import {
  errorResponse,
  notFoundResponse,
  successResponse,
} from "../utils/response.util.js";
import { sendEnergySignal, ConnectionError, SIGNAL_TYPES } from "../services/connection.service.js";
import { parsePagination, pageMeta } from "../utils/pagination.util.js";
import { logEvent, EVENT } from "../utils/events.util.js";

const personSelect = { id: true, profile: { select: { fullName: true, profileImage: true } } };
const signalSelect = {
  id: true,
  type: true,
  content: true,
  acknowledged: true,
  createdAt: true,
  sender: { select: personSelect },
  receiver: { select: personSelect },
};

/**
 * Signals I received (inbox). ?direction=sent returns the ones I sent.
 */
export const getMyEnergySignals = async (req, res) => {
  try {
    const pg = parsePagination(req.query);
    const where = req.query.direction === "sent" ? { senderId: req.userId } : { receiverId: req.userId };
    const [signals, total] = await Promise.all([
      prisma.energySignal.findMany({ where, select: signalSelect, orderBy: { createdAt: "desc" }, skip: pg.skip, take: pg.take }),
      prisma.energySignal.count({ where }),
    ]);
    return res.status(200).json({ success: true, message: "Energy signals fetched successfully", data: signals, meta: pageMeta(pg, total) });
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch energy signals");
  }
};

export const getEnergySignalById = async (req, res) => {
  try {
    const signal = await prisma.energySignal.findFirst({
      where: { id: req.params.id, OR: [{ receiverId: req.userId }, { senderId: req.userId }] },
      select: signalSelect,
    });
    if (!signal) return notFoundResponse(res, "Energy signal not found");
    if (signal.receiver.id === req.userId && !signal.acknowledged) {
      logEvent(req.userId, EVENT.SIGNAL_ACKNOWLEDGED, { targetUserId: signal.sender.id });
    }
    return successResponse(res, signal, "Energy signal fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch energy signal");
  }
};

export const deleteEnergySignal = async (req, res) => {
  try {
    const existing = await prisma.energySignal.findFirst({
      where: { id: req.params.id, OR: [{ receiverId: req.userId }, { senderId: req.userId }] },
      select: { id: true },
    });
    if (!existing) return notFoundResponse(res, "Energy signal not found");
    await prisma.energySignal.delete({ where: { id: existing.id } });
    return successResponse(res, null, "Energy signal deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete energy signal");
  }
};

export const deleteAllMyEnergySignals = async (req, res) => {
  try {
    await prisma.energySignal.deleteMany({
      where: { OR: [{ receiverId: req.userId }, { senderId: req.userId }] },
    });
    return successResponse(res, null, "All energy signals deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete energy signals");
  }
};

/**
 * Send an energy signal (a song, word, reflection or like).
 * If the other person has already signalled you, chat unlocks instantly.
 * Body: { receiverId, type: LIKE|SONG|WORD|REFLECTION, content }
 */
export const createEnergySignal = async (req, res) => {
  try {
    const { receiverId, type, content } = req.body || {};
    const { signal, connected } = await sendEnergySignal(req.userId, receiverId, { type, content });
    return successResponse(
      res,
      { signal, isMatch: connected, connected, chatUnlocked: connected },
      connected ? "It's a Match! Chat is unlocked" : "Energy signal sent",
      201
    );
  } catch (err) {
    if (err instanceof ConnectionError) return errorResponse(res, err.message, err.status);
    console.error(err);
    return errorResponse(res, "Failed to send energy signal");
  }
};

export const getSignalTypes = (_req, res) => successResponse(res, SIGNAL_TYPES, "Signal types fetched");
