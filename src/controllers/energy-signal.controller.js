import prisma from "../prisma/client.js";
import {
  errorResponse,
  notFoundResponse,
  successResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

/**
 * Get all energy signals for current user (protected)
 */
export const getMyEnergySignals = async (req, res) => {
  try {
    const auth = req.user;

    const signals = await prisma.energySignal.findMany({
      where: { receiverId: auth.id },
      select: {
        id: true,
        type: true,
        content: true,
        acknowledged: true,
        createdAt: true,
        sender: {
          select: {
            id: true,
            profile: {
              select: {
                fullName: true,
              },
            },
            email: true,
          },
        },
        receiver: {
          select: {
            id: true,
            profile: {
              select: {
                fullName: true,
              },
            },
            email: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return successResponse(res, signals, "Energy signals fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch energy signals");
  }
};

/**
 * Get single energy signal by ID (protected)
 */
export const getEnergySignalById = async (req, res) => {
  try {
    const auth = req.user;
    const { id } = req.params;

    const signal = await prisma.energySignal.findFirst({
      where: {
        id,
        OR: [{ receiverId: auth.id }, { senderId: auth.id }],
      },
      select: {
        id: true,
        type: true,
        content: true,
        acknowledged: true,
        createdAt: true,
        sender: {
          select: { id: true, fullName: true, email: true },
        },
        receiver: {
          select: { id: true, fullName: true, email: true },
        },
      },
    });

    if (!signal) return notFoundResponse(res, "Energy signal not found");

    return successResponse(res, signal, "Energy signal fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch energy signal");
  }
};

/**
 * Delete single energy signal (protected)
 */
export const deleteEnergySignal = async (req, res) => {
  try {
    const auth = req.user;
    const { id } = req.params;

    const existing = await prisma.energySignal.findFirst({
      where: {
        id,
        OR: [{ receiverId: auth.id }, { senderId: auth.id }],
      },
    });
    if (!existing) return notFoundResponse(res, "Energy signal not found");

    await prisma.energySignal.delete({ where: { id } });

    return successResponse(res, null, "Energy signal deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete energy signal");
  }
};

/**
 * Delete all energy signals for current user (protected)
 */
export const deleteAllMyEnergySignals = async (req, res) => {
  try {
    const auth = req.user;

    await prisma.energySignal.deleteMany({
      where: {
        OR: [{ receiverId: auth.id }, { senderId: auth.id }],
      },
    });

    return successResponse(
      res,
      null,
      "All energy signals deleted successfully",
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete energy signals");
  }
};

/**
 * Send an energy signal (Like/Connect)
 * If mutual, create match
 */
export const createEnergySignal = async (req, res) => {
  try {
    const auth = req.user;
    const { receiverId, type, content } = req.body;

    if (!receiverId)
      return validationErrorResponse(res, [
        { field: "receiverId", message: "Receiver ID required" },
      ]);
    if (receiverId === auth.id)
      return errorResponse(res, "Cannot signal yourself", 400);

    // Check if already signaled
    const existing = await prisma.energySignal.findFirst({
      where: {
        senderId: auth.id,
        receiverId: receiverId,
        type: type || "Like",
      },
    });

    if (existing) return errorResponse(res, "Signal already sent", 400);

    // Create Signal
    const newSignal = await prisma.energySignal.create({
      data: {
        senderId: auth.id,
        receiverId,
        type: type || "Like",
        content: content || "",
      },
    });

    // Check for reverse signal (Mutual Like)
    const reverseSignal = await prisma.energySignal.findFirst({
      where: {
        senderId: receiverId,
        receiverId: auth.id,
      },
    });

    let isMatch = false;
    if (reverseSignal) {
      isMatch = true;

      // Get compatibility score if available
      const suggestion = await prisma.compatibilitySuggestion.findUnique({
        where: {
          userId_suggestedUserId: {
            userId: auth.id,
            suggestedUserId: receiverId,
          },
        },
      });

      const score = suggestion?.percentage || 70;

      // Create Mutual Matches
      await prisma.$transaction([
        prisma.match.create({
          data: {
            userId: auth.id,
            matchedUserId: receiverId,
            score: score,
            description: suggestion?.description || "Mutual Energy Signal",
            isPerfect: score >= 90,
          },
        }),
        // Match for Them -> Me
        prisma.match.create({
          data: {
            userId: receiverId,
            matchedUserId: auth.id,
            score: score,
            description: suggestion?.description || "Mutual Energy Signal",
            isPerfect: score >= 90,
          },
        }),
      ]);
    }

    return successResponse(
      res,
      { signal: newSignal, isMatch },
      isMatch ? "It's a Match!" : "Energy signal sent",
    );
  } catch (err) {
    console.error(err);
    if (err.code === "P2002") {
      return errorResponse(res, "Signal already sent", 400);
    }
    return errorResponse(res, "Failed to send energy signal");
  }
};
