import prisma from "../prisma/client.js";
import OpenAI from "openai";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import { generateAstroProfile } from "../utils/openai.util.js";
import { calculateDeterministicPlacements } from "../utils/astrologyCalculator.util.js";
import { generateInitialHoroscopesForUser } from "../jobs/astrology.cron.js";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

/**
 * Generate astrological profile for a user
 */
export const generateAstrologicalProfile = async (req, res) => {
  try {
    const auth = req.user;
    const user = await prisma.user.findUnique({
      where: { id: auth.id },
      include: { profile: true },
    });

    if (!user || !user.profile) {
      return notFoundResponse(res, "User profile not found");
    }

    const { dateOfBirth, timeOfBirth } = user.profile;
    if (!dateOfBirth) {
      return validationErrorResponse(res, [
        { field: "dateOfBirth", message: "Date of birth required" },
      ]);
    }

    const { latitude, longitude } = user.profile.coordinates || {
      latitude: null,
      longitude: null,
    };

    const deterministicPlacements = calculateDeterministicPlacements(
      dateOfBirth,
      timeOfBirth,
      latitude,
      longitude,
    );

    const astroData = await generateAstroProfile(
      user.profile,
      deterministicPlacements,
    );

    if (!astroData) {
      return errorResponse(res, "Failed to generate astrological data");
    }

    const profile = await prisma.astrologicalProfile.upsert({
      where: { userId: auth.id },
      update: astroData,
      create: { ...astroData, userId: auth.id },
    });

    return successResponse(
      res,
      profile,
      "Astrological profile generated successfully",
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to generate astrological profile");
  }
};

/**
 * Get astrological profile of logged-in user
 */
export const getAstrologicalProfile = async (req, res) => {
  try {
    const auth = req.user;
    const profile = await prisma.astrologicalProfile.findUnique({
      where: { userId: auth.id },
    });

    if (!profile)
      return notFoundResponse(res, "Astrological profile not found");
    return successResponse(
      res,
      profile,
      "Astrological profile fetched successfully",
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch astrological profile");
  }
};

/**
 * Fetch latest updates for logged-in user's zodiac sign
 */
export const getAstroUpdates = async (req, res) => {
  try {
    const auth = req.user;
    const profile = await prisma.astrologicalProfile.findUnique({
      where: { userId: auth.id },
    });

    if (!profile)
      return notFoundResponse(res, "Astrological profile not found");

    let updates = await prisma.update.findMany({
      where: { userId: auth.id },
      include: { breakdowns: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    });

    if (updates.length === 0) {
      console.log(`[getAstroUpdates] No updates found for user ${auth.id}. Generating initial horoscopes...`);
      await generateInitialHoroscopesForUser(auth.id);
      updates = await prisma.update.findMany({
        where: { userId: auth.id },
        include: { breakdowns: true },
        orderBy: { createdAt: "desc" },
        take: 5,
      });
    }

    return successResponse(
      res,
      updates,
      "Astrological updates fetched successfully",
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch updates");
  }
};
