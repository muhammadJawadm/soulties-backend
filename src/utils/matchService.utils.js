import prisma from "../prisma/client.js";

const ZODIAC_DATA = {
  Aries: { element: "Fire", quality: "Cardinal", index: 0 },
  Taurus: { element: "Earth", quality: "Fixed", index: 1 },
  Gemini: { element: "Air", quality: "Mutable", index: 2 },
  Cancer: { element: "Water", quality: "Cardinal", index: 3 },
  Leo: { element: "Fire", quality: "Fixed", index: 4 },
  Virgo: { element: "Earth", quality: "Mutable", index: 5 },
  Libra: { element: "Air", quality: "Cardinal", index: 6 },
  Scorpio: { element: "Water", quality: "Fixed", index: 7 },
  Sagittarius: { element: "Fire", quality: "Mutable", index: 8 },
  Capricorn: { element: "Earth", quality: "Cardinal", index: 9 },
  Aquarius: { element: "Air", quality: "Fixed", index: 10 },
  Pisces: { element: "Water", quality: "Mutable", index: 11 },
};

/**
 * Helper for safe string comparison
 */
const compare = (a, b) =>
  a &&
  b &&
  a.toString().toLowerCase().trim() === b.toString().toLowerCase().trim();

/**
 * Calculate the aspect score between two zodiac signs
 */
const getAspectScore = (signA, signB) => {
  if (!signA || !signB) return 0;
  const a = ZODIAC_DATA[signA];
  const b = ZODIAC_DATA[signB];
  if (!a || !b) return 0;

  const diff = Math.abs(a.index - b.index);
  const distance = Math.min(diff, 12 - diff);

  if (distance === 0) return 1.0; // Conjunction
  if (distance === 4) return 0.9; // Trine
  if (distance === 2) return 0.7; // Sextile
  if (distance === 6) return 0.5; // Opposition
  if (distance === 3) return 0.3; // Square
  return 0.1; 
};

/**
 * Generate a unique energy signature string
 */
export const generateEnergySignature = (profile) => {
  if (!profile || !profile.sunSign || !profile.moonSign) return "Balanced Energy";
  const sun = ZODIAC_DATA[profile.sunSign];
  const moon = ZODIAC_DATA[profile.moonSign];
  if (!sun || !moon) return "Balanced";
  return `${sun.element}-${sun.quality} | ${moon.element}-${moon.quality}`;
};

/**
 * Calculate detailed match metrics and orbit mapping
 */
export const calculateMatchDetails = (userProfile, candidateProfile) => {
  let score = 0;

  const u = userProfile.astrologicalProfile || {};
  const v = candidateProfile.astrologicalProfile || {};

  // --- Per-sign scores (0-100 percentage) ---
  const sunScore    = Math.round(getAspectScore(u.sunSign,    v.sunSign)    * 100);
  const moonScore   = Math.round(getAspectScore(u.moonSign,   v.moonSign)   * 100);
  const risingScore = Math.round(getAspectScore(u.risingSign, v.risingSign) * 100);
  const venusScore  = Math.round(getAspectScore(u.venusSign,  v.venusSign)  * 100);
  const marsScore   = Math.round(getAspectScore(u.marsSign,   v.marsSign)   * 100);

  // 1. Astro Alignment (Max 50 points)
  //    Weighted: sun*20 + moon*15 + rising*10 + venus*5 + mars*5  (max 55 raw points)
  const astroScore =
    (sunScore / 100) * 20 +
    (moonScore / 100) * 15 +
    (risingScore / 100) * 10 +
    (venusScore / 100) * 5 +
    (marsScore / 100) * 5;

  const cosmicCompatibility = Math.round((astroScore / 55) * 100);
  score += (astroScore / 55) * 50;

  // firstImpressionMatch → rising sign harmony (0-100)
  const firstImpressionMatch = risingScore;

  const breakdown = {
    cosmicCompatibility,
    sun: sunScore,
    moon: moonScore,
    rising: risingScore,
    firstImpressionMatch,
    coreIdentityMatch: sunScore,       // sun = core identity
    emotionalCompatibility: moonScore, // moon = emotional self
  };

  // 2. Thrive/Provide Alignment (Max 20 points)
  if (u.forMeToThrive && v.whatICanProvide) {
    const uWords = u.forMeToThrive.toLowerCase().split(/\s+/);
    const vText = v.whatICanProvide.toLowerCase();
    const matchCount = uWords.filter(w => w.length > 3 && vText.includes(w)).length;
    score += Math.min(matchCount * 2, 20);
  }

  // 3. Love Languages (Max 20 points)
  const uLangs = userProfile.preferences?.loveLanguages || [];
  const cLangs = candidateProfile.preferences?.loveLanguages || [];
  if (uLangs.length && cLangs.length) {
    const shared = uLangs.filter(l => cLangs.some(cl => compare(l, cl)));
    score += Math.min(shared.length * 5, 20);
  }

  // 4. Lifestyle (Max 10 points)
  const extractNames = (list) => (list || []).map(i => i.name.toLowerCase());
  const uLifestyle = [...extractNames(userProfile.Lifestyle?.hobbies), ...extractNames(userProfile.Lifestyle?.interests)];
  const cLifestyle = [...extractNames(candidateProfile.Lifestyle?.hobbies), ...extractNames(candidateProfile.Lifestyle?.interests)];
  const overlap = uLifestyle.filter(item => cLifestyle.includes(item)).length;
  score += Math.min(overlap * 2, 10);

  const normalizedScore = Math.min(Math.round(score), 100);
  breakdown.overall = normalizedScore;

  // --- Orbit Rendering Math (Production Grade) ---
  const combinedId = [userProfile.id, candidateProfile.id].sort().join("");
  let hash = 0;
  for (let i = 0; i < combinedId.length; i++) {
    hash = (hash << 5) - hash + combinedId.charCodeAt(i);
    hash |= 0;
  }
  
  // Radius with deterministic jitter (+/- 0.3) to avoid perfect overlaps
  const jitter = ((Math.abs(hash) % 100) / 100) * 0.6 - 0.3;
  const baseRadius = 1 + (9 * (1 - normalizedScore / 100)); // 1 to 10 scale
  const radius = parseFloat(Math.max(1, Math.min(10, baseRadius + jitter)).toFixed(2));
  
  const theta = Math.abs(hash % 360);

  return {
    score: normalizedScore,
    breakdown,
    energySignature: generateEnergySignature(v),
    orbit: {
      radius,
      theta,
      normalizedX: parseFloat((radius * Math.cos((theta * Math.PI) / 180)).toFixed(3)),
      normalizedY: parseFloat((radius * Math.sin((theta * Math.PI) / 180)).toFixed(3)),
    },
  };
};

/**
 * Fetch and filter candidates based on production criteria
 */
export const generateMatchesForUser = async (userId) => {
  console.log(`[generateMatchesForUser] Starting match generation for user ID: ${userId}`);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      astrologicalProfile: true,
      preferences: true,
      Lifestyle: { include: { hobbies: true, interests: true } },
      blockedUsers: { select: { blockedId: true } },
    }
  });

  if (!user?.astrologicalProfile) {
    console.warn(`[generateMatchesForUser] User ${userId} has no astrologicalProfile. Aborting match generation.`);
    return [];
  }

  const blockedIds = user.blockedUsers.map(b => b.blockedId);

  // Production Filter: blocked, age range, etc.
  const candidates = await prisma.user.findMany({
    where: {
      id: { notIn: [userId, ...blockedIds] },
      astrologicalProfile: { isNot: null },
      isOnboarded: true,
      // Add age filtering if profile.dateOfBirth exists
      profile: {
        isNot: null,
      }
    },
    include: {
      astrologicalProfile: true,
      preferences: true,
      profile: true,
      Lifestyle: { include: { hobbies: true, interests: true } },
    }
  });

  console.log(`[generateMatchesForUser] Found ${candidates.length} potential candidates for user ${userId}`);

  const matches = candidates.map(c => {
    const details = calculateMatchDetails(user, c);
    return {
      userId: c.id,
      score: details.score,
      breakdown: details.breakdown,
      orbit: details.orbit,
      energySignature: details.energySignature,
      description: `Match: ${details.score}%`,
    };
  });

  matches.sort((a, b) => b.score - a.score);

  console.log(`[generateMatchesForUser] Generated ${matches.length} matches for user ${userId}. Top score: ${matches.length > 0 ? matches[0].score : 'N/A'}`);

  // Sync to DB — both CompatibilitySuggestion and Match tables
  const top50 = matches.slice(0, 50);

  console.log(`[generateMatchesForUser] Saving top ${top50.length} matches to DB for user ${userId}...`);

  await prisma.$transaction([
    // Upsert compatibility suggestions
    ...top50.map(m =>
      prisma.compatibilitySuggestion.upsert({
        where: { userId_suggestedUserId: { userId, suggestedUserId: m.userId } },
        update: { percentage: m.score, description: m.description },
        create: { userId, suggestedUserId: m.userId, percentage: m.score, description: m.description },
      })
    ),
    // Upsert Match records so compatibilityBreakdown is never null
    ...top50.map(m =>
      prisma.match.upsert({
        where: { userId_matchedUserId: { userId, matchedUserId: m.userId } },
        update: {
          score: m.score,
          description: m.description,
          compatibilityBreakdown: m.breakdown,
        },
        create: {
          userId,
          matchedUserId: m.userId,
          score: m.score,
          description: m.description,
          compatibilityBreakdown: m.breakdown,
          status: "PENDING",
        },
      })
    ),
  ]);

  console.log(`[generateMatchesForUser] Successfully saved matches for user ${userId}`);

  return matches;
};
