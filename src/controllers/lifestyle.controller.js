import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
} from "../utils/response.util.js";

/**
 * Get current user's lifestyle (protected)
 */
export const getMyLifestyle = async (req, res) => {
  try {
    const auth = req.user;

    const lifestyle = await prisma.lifestyle.findUnique({
      where: { userId: auth.id },
      select: {
        id: true,
        hobbies: { select: { id: true, name: true } },
        interests: { select: { id: true, name: true } },
        activities: { select: { id: true, name: true } },
        user: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!lifestyle) return notFoundResponse(res, "Lifestyle not found");

    return successResponse(res, lifestyle, "Lifestyle fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch lifestyle");
  }
};

/**
 * Delete current user's lifestyle (protected)
 */
export const deleteMyLifestyle = async (req, res) => {
  try {
    const auth = req.user;

    const existing = await prisma.lifestyle.findUnique({
      where: { userId: auth.id },
    });

    if (!existing) return notFoundResponse(res, "Lifestyle not found");

    await prisma.lifestyle.delete({ where: { userId: auth.id } });

    return successResponse(res, null, "Lifestyle deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete lifestyle");
  }
};

/**
 * Delete all lifestyles (admin only)
 */
export const deleteAllLifestyles = async (_req, res) => {
  try {
    await prisma.lifestyle.deleteMany();

    return successResponse(res, null, "All lifestyles deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete lifestyles");
  }
};
