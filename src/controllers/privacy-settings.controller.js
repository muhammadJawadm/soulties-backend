import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

/**
 * Get current user's privacy settings (protected)
 */
export const getMyPrivacySettings = async (req, res) => {
  try {
    const auth = req.user;

    const settings = await prisma.privacySettings.findUnique({
      where: { userId: auth.id },
      select: {
        id: true,
        profilePublic: true,
        showLocation: true,
        showZodiac: true,
        showHobbies: true,
        showInterests: true,
        showActivities: true,
        showSocial: true,
        userId: true,
      },
    });

    if (!settings) return notFoundResponse(res, "Privacy settings not found");

    return successResponse(
      res,
      settings,
      "Privacy settings fetched successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch privacy settings");
  }
};

/**
 * Delete current user's privacy settings (protected)
 */
export const deleteMyPrivacySettings = async (req, res) => {
  try {
    const auth = req.user;

    const existing = await prisma.privacySettings.findUnique({
      where: { userId: auth.id },
    });
    if (!existing) return notFoundResponse(res, "Privacy settings not found");

    await prisma.privacySettings.delete({ where: { userId: auth.id } });

    return successResponse(res, null, "Privacy settings deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete privacy settings");
  }
};

/**
 * Delete all privacy settings (admin only - protected)
 */
export const deleteAllPrivacySettings = async (_req, res) => {
  try {
    await prisma.privacySettings.deleteMany();
    return successResponse(
      res,
      null,
      "All privacy settings deleted successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete privacy settings");
  }
};

const PRIVACY_FIELDS = ["profilePublic", "showLocation", "showZodiac", "showHobbies", "showInterests", "showActivities", "showSocial"];

/**
 * Update privacy settings (protected) — all fields are booleans.
 *   profilePublic=false → only people you are connected with see your full profile.
 */
export const updateMyPrivacySettings = async (req, res) => {
  try {
    const data = {};
    const errors = [];
    for (const k of PRIVACY_FIELDS) {
      if (req.body?.[k] === undefined) continue;
      typeof req.body[k] === "boolean" ? (data[k] = req.body[k]) : errors.push({ field: k, message: `${k} must be true or false` });
    }
    if (errors.length) return validationErrorResponse(res, errors);
    if (!Object.keys(data).length) return validationErrorResponse(res, [{ field: "body", message: "Nothing to update" }]);

    const settings = await prisma.privacySettings.upsert({
      where: { userId: req.userId },
      update: data,
      create: { userId: req.userId, ...data },
    });
    return successResponse(res, settings, "Privacy settings updated successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update privacy settings");
  }
};
