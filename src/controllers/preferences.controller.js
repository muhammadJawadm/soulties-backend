import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
} from "../utils/response.util.js";

/**
 * Get current user's preferences (protected)
 */
export const getMyPreferences = async (req, res) => {
  try {
    const auth = req.user;

    const preferences = await prisma.preferences.findUnique({
      where: { userId: auth.id },
      select: {
        id: true,
        soulmateBelief: true,
        loveLanguages: true,
        relationshipType: true,
        sharedSpirituality: true,
        independenceInLove: true,
        compatibilityFocus: true,
        userId: true,
      },
    });

    if (!preferences) return notFoundResponse(res, "Preferences not found");

    return successResponse(
      res,
      preferences,
      "Preferences fetched successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch preferences");
  }
};

/**
 * Delete current user's preferences (protected)
 */
export const deleteMyPreferences = async (req, res) => {
  try {
    const auth = req.user;

    const existing = await prisma.preferences.findUnique({
      where: { userId: auth.id },
    });
    if (!existing) return notFoundResponse(res, "Preferences not found");

    await prisma.preferences.delete({ where: { userId: auth.id } });

    return successResponse(res, null, "Preferences deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete preferences");
  }
};

/**
 * Delete all preferences (admin only - protected)
 */
export const deleteAllPreferences = async (_req, res) => {
  try {
    await prisma.preferences.deleteMany();
    return successResponse(res, null, "All preferences deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete preferences");
  }
};
