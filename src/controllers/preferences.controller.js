import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  forbiddenResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import { LoveLanguage, RelationshipType, CompatibilityFocus } from "@prisma/client";
import env from "../config/env.js";
import { getUserTier } from "../services/tier.service.js";

/**
 * Get current user's preferences (protected)
 */
export const getMyPreferences = async (req, res) => {
  try {
    const auth = req.user;

    const preferences = await prisma.preferences.findUnique({
      where: { userId: auth.id },
      select: {
        minAge: true,
        maxAge: true,
        maxDistance: true,
        interestedIn: true,
        astroFocus: true,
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

const ASTRO_FOCUS = ["sun", "moon", "rising", "venus", "mars"];

/**
 * Update matching preferences (protected). Everything is optional.
 * minAge/maxAge/maxDistance/interestedIn apply to everyone; astroFocus needs Luminary Lunar or above.
 */
export const updateMyPreferences = async (req, res) => {
  try {
    const b = req.body || {};
    const errors = [];
    const data = {};
    const isInt = (v) => Number.isInteger(v);

    if (b.minAge !== undefined) isInt(b.minAge) && b.minAge >= env.MIN_AGE && b.minAge <= 120 ? (data.minAge = b.minAge) : errors.push({ field: "minAge", message: `minAge must be a whole number from ${env.MIN_AGE} to 120` });
    if (b.maxAge !== undefined) isInt(b.maxAge) && b.maxAge >= env.MIN_AGE && b.maxAge <= 120 ? (data.maxAge = b.maxAge) : errors.push({ field: "maxAge", message: `maxAge must be a whole number from ${env.MIN_AGE} to 120` });
    if ((data.minAge ?? b.minAge) > (data.maxAge ?? b.maxAge)) errors.push({ field: "minAge", message: "minAge cannot be greater than maxAge" });
    if (b.maxDistance !== undefined) b.maxDistance === null || (isInt(b.maxDistance) && b.maxDistance >= 1 && b.maxDistance <= 20000) ? (data.maxDistance = b.maxDistance) : errors.push({ field: "maxDistance", message: "maxDistance must be a number of km (1-20000) or null for anywhere" });
    if (b.interestedIn !== undefined) Array.isArray(b.interestedIn) && b.interestedIn.length <= 10 && b.interestedIn.every((g) => typeof g === "string" && g.length <= 50) ? (data.interestedIn = b.interestedIn) : errors.push({ field: "interestedIn", message: "interestedIn must be an array of up to 10 gender strings" });
    if (b.loveLanguages !== undefined) Array.isArray(b.loveLanguages) && b.loveLanguages.every((l) => Object.values(LoveLanguage).includes(l)) ? (data.loveLanguages = b.loveLanguages) : errors.push({ field: "loveLanguages", message: `Must be an array of: ${Object.values(LoveLanguage).join(", ")}` });
    if (b.relationshipType !== undefined) b.relationshipType === null || Object.values(RelationshipType).includes(b.relationshipType) ? (data.relationshipType = b.relationshipType) : errors.push({ field: "relationshipType", message: `Must be one of: ${Object.values(RelationshipType).join(", ")}` });
    if (b.compatibilityFocus !== undefined) b.compatibilityFocus === null || Object.values(CompatibilityFocus).includes(b.compatibilityFocus) ? (data.compatibilityFocus = b.compatibilityFocus) : errors.push({ field: "compatibilityFocus", message: `Must be one of: ${Object.values(CompatibilityFocus).join(", ")}` });
    for (const k of ["soulmateBelief", "sharedSpirituality", "independenceInLove"]) {
      if (b[k] === undefined) continue;
      b[k] === null || typeof b[k] === "boolean" ? (data[k] = b[k]) : errors.push({ field: k, message: `${k} must be true or false` });
    }
    if (b.astroFocus !== undefined) {
      if (b.astroFocus !== null && !ASTRO_FOCUS.includes(b.astroFocus)) errors.push({ field: "astroFocus", message: `astroFocus must be one of: ${ASTRO_FOCUS.join(", ")} or null` });
      else if (b.astroFocus !== null && !(await getUserTier(req.userId)).astroFilters)
        return forbiddenResponse(res, "Astrological focus filters are available on Luminary Lunar and above");
      else data.astroFocus = b.astroFocus;
    }
    if (errors.length) return validationErrorResponse(res, errors);
    if (!Object.keys(data).length) return validationErrorResponse(res, [{ field: "body", message: "Nothing to update" }]);

    const preferences = await prisma.preferences.upsert({
      where: { userId: req.userId },
      update: data,
      create: { userId: req.userId, ...data },
    });
    return successResponse(res, preferences, "Preferences updated successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update preferences");
  }
};
