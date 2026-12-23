import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import { calculateTransits } from "../utils/astrologyCalculator.util.js";
import { computeAndStoreChart, generateAndStoreNarrative } from "../services/astro.service.js";
import { generateInitialHoroscopesForUser } from "../services/horoscope.service.js";
import { logEvent, EVENT } from "../utils/events.util.js";

/**
 * Generate (or regenerate) the signed-in user's astrological profile.
 * Placements come from the deterministic chart engine; the AI only writes the narrative.
 */
export const generateAstrologicalProfile = async (req, res) => {
  try {
    const profile = await prisma.userProfile.findUnique({ where: { userId: req.userId } });
    if (!profile) return notFoundResponse(res, "User profile not found");
    if (!profile.dateOfBirth)
      return validationErrorResponse(res, [{ field: "dateOfBirth", message: "Date of birth required" }]);

    const astro = await computeAndStoreChart(req.userId);
    if (!astro) return errorResponse(res, "Failed to generate astrological data");
    await generateAndStoreNarrative(req.userId);

    const result = await prisma.astrologicalProfile.findUnique({ where: { userId: req.userId } });
    return successResponse(res, result, "Astrological profile generated successfully");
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
    const profile = await prisma.astrologicalProfile.findUnique({ where: { userId: req.userId } });
    if (!profile) return notFoundResponse(res, "Astrological profile not found");
    return successResponse(res, profile, "Astrological profile fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch astrological profile");
  }
};

/**
 * Latest horoscope updates for the logged-in user
 */
export const getAstroUpdates = async (req, res) => {
  try {
    const profile = await prisma.astrologicalProfile.findUnique({ where: { userId: req.userId } });
    if (!profile) return notFoundResponse(res, "Astrological profile not found");

    const query = () =>
      prisma.update.findMany({
        where: { userId: req.userId },
        include: { breakdowns: true },
        orderBy: { createdAt: "desc" },
        take: 5,
      });
    let updates = await query();
    if (updates.length === 0 && profile.sunSign) {
      await generateInitialHoroscopesForUser(req.userId);
      updates = await query();
    }
    logEvent(req.userId, EVENT.UPDATE_VIEWED);
    return successResponse(res, updates, "Astrological updates fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch updates");
  }
};

// ---------------------------------------------------------------------------
// Astrological events (retrogrades) and their personal impact
// ---------------------------------------------------------------------------
const RETROGRADE_INFO = {
  mercury: {
    theme: "communication, technology and travel",
    guidance: "Re-read messages before sending, back up important files and leave buffer time for plans.",
  },
  venus: {
    theme: "love, values and self-worth",
    guidance: "Revisit what you truly want in relationships rather than starting something new in a rush.",
  },
  mars: {
    theme: "drive, action and conflict",
    guidance: "Channel energy into finishing existing projects; avoid forcing confrontations.",
  },
  jupiter: { theme: "growth, optimism and opportunity", guidance: "Reflect on where you want to expand before committing." },
  saturn: { theme: "responsibility, boundaries and structure", guidance: "Review commitments and strengthen healthy boundaries." },
  uranus: { theme: "change and independence", guidance: "Notice which changes you are resisting." },
  neptune: { theme: "intuition and illusion", guidance: "Ground big decisions in facts as well as feelings." },
  pluto: { theme: "transformation and power", guidance: "Look inward at what is ready to be released." },
};
const PLACEMENT_LABEL = { sunSign: "Sun", moonSign: "Moon", risingSign: "Rising", venusSign: "Venus", marsSign: "Mars" };

/**
 * GET /astrology/events — current retrogrades with how each one touches YOU.
 * "Touches" = the retrograde planet currently sits in the same sign as one of your core placements.
 */
export const getAstroEvents = async (req, res) => {
  try {
    const transits = calculateTransits();
    if (!transits) return errorResponse(res, "Could not compute current transits", 503);
    const profile = await prisma.astrologicalProfile.findUnique({ where: { userId: req.userId } });

    const retrogrades = transits.retrogrades
      .filter((p) => RETROGRADE_INFO[p])
      .map((planet) => {
        const sign = transits.planets[planet].sign;
        const touched = profile
          ? Object.entries(PLACEMENT_LABEL)
              .filter(([k]) => profile[k] && profile[k] === sign)
              .map(([, label]) => label)
          : [];
        return {
          planet,
          sign,
          ...RETROGRADE_INFO[planet],
          personalImpact: touched.length
            ? `${planet[0].toUpperCase() + planet.slice(1)} is retrograde in ${sign}, the sign of your ${touched.join(" and ")} — expect this to feel personal.`
            : `${planet[0].toUpperCase() + planet.slice(1)} is retrograde in ${sign}. It colours the collective mood more than your own chart right now.`,
          touchesYourPlacements: touched,
        };
      });

    return successResponse(
      res,
      {
        asOf: transits.date,
        sky: Object.fromEntries(Object.entries(transits.planets).map(([k, v]) => [k, { sign: v.sign, retrograde: v.retrograde }])),
        retrogrades,
      },
      "Astrological events fetched successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch astrological events");
  }
};
