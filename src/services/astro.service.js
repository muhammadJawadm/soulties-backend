import prisma from "../prisma/client.js";
import { calculateChart } from "../utils/astrologyCalculator.util.js";
import { geocodePlace } from "../utils/geo.util.js";
import { generateAstroNarrative } from "../utils/openai.util.js";
import { generateEnergySignature } from "../utils/matchScoring.util.js";

// Deterministic "influence" weights shown in the UI. They are fixed rules, NOT AI estimates.
export const PLACEMENT_INFLUENCE = {
  sunSignPercentage: 30,
  moonSignPercentage: 25,
  risingSignPercentage: 20,
  venusSignPercentage: 15,
  marsSignPercentage: 10,
};

/** Makes sure the profile has birth coordinates; geocodes the birthplace if needed. */
export const ensureBirthCoordinates = async (profile) => {
  if (Number.isFinite(profile.birthLatitude) && Number.isFinite(profile.birthLongitude)) {
    return { latitude: profile.birthLatitude, longitude: profile.birthLongitude };
  }
  const query = [profile.locationOfBirth, profile.country].filter(Boolean).join(", ");
  const hit = await geocodePlace(profile.locationOfBirth ? query : null);
  if (!hit) return null;
  await prisma.userProfile.update({
    where: { userId: profile.userId },
    data: { birthLatitude: hit.latitude, birthLongitude: hit.longitude },
  });
  return { latitude: hit.latitude, longitude: hit.longitude };
};

/**
 * Computes the deterministic chart (sun/moon/rising/venus/mars + all planets + houses)
 * and stores it. Safe to call repeatedly. Keeps any existing AI narrative text.
 */
export const computeAndStoreChart = async (userId) => {
  const profile = await prisma.userProfile.findUnique({ where: { userId } });
  if (!profile?.dateOfBirth) return null;

  const coords = await ensureBirthCoordinates(profile);
  const res = calculateChart({
    date: profile.dateOfBirth,
    time: profile.timeOfBirth,
    latitude: coords?.latitude ?? null,
    longitude: coords?.longitude ?? null,
  });
  if (!res.ok) return null;

  const p = res.placements;
  const data = {
    ...p,
    ...Object.fromEntries(
      Object.entries(PLACEMENT_INFLUENCE).map(([k, v]) => [k, p[k.replace("Percentage", "")] ? v : null])
    ),
    chart: res.chart,
    chartComputedAt: new Date(),
  };
  const astro = await prisma.astrologicalProfile.upsert({
    where: { userId },
    update: data,
    create: { ...data, userId },
  });
  await prisma.userProfile.update({
    where: { userId },
    data: { energySignature: generateEnergySignature(p) },
  });
  return astro;
};

/** Writes the two narrative fields with the LLM (no-op when AI is unavailable). */
export const generateAndStoreNarrative = async (userId) => {
  const astro = await prisma.astrologicalProfile.findUnique({ where: { userId } });
  if (!astro?.sunSign) return null;
  const narrative = await generateAstroNarrative(astro);
  if (!narrative || (!narrative.forMeToThrive && !narrative.whatICanProvide)) return null;
  return prisma.astrologicalProfile.update({ where: { userId }, data: narrative });
};

/**
 * Everything that must happen after a profile is created or its birth data changes.
 * Heavy/slow parts run in the background so API responses stay fast.
 */
export const runPostProfileTasks = async (userId, { resetStale = false } = {}) => {
  try {
    const { generateInitialHoroscopesForUser } = await import("./horoscope.service.js");
    const { refreshPoolAndPulls } = await import("./match.service.js");

    if (resetStale) {
      await prisma.update.deleteMany({ where: { userId } });
      await prisma.compatibilitySuggestion.deleteMany({ where: { userId } });
      await prisma.dailyPull.deleteMany({ where: { userId, date: { gte: startOfTodayUtc() } } });
    }
    const astro = await computeAndStoreChart(userId);
    if (!astro) return;
    await generateAndStoreNarrative(userId);
    await refreshPoolAndPulls(userId);
    await generateInitialHoroscopesForUser(userId);
  } catch (err) {
    console.error(`[astro] post-profile tasks failed for ${userId}:`, err.message);
  }
};

export const startOfTodayUtc = (now = new Date()) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

/** Fire-and-forget wrapper used by controllers. */
export const runPostProfileTasksInBackground = (userId, opts) => {
  setImmediate(() => {
    runPostProfileTasks(userId, opts).catch((e) => console.error("[astro] background error:", e.message));
  });
};
