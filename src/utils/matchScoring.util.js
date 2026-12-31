import { DEFAULT_MATCHING_CONFIG } from "../config/matching.config.js";
import { TIERS } from "../config/tiers.config.js";
import { houseForLongitude } from "./astrologyCalculator.util.js";

export const ZODIAC_DATA = {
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

const COMPLEMENTARY = new Set(["Fire|Air", "Air|Fire", "Earth|Water", "Water|Earth"]);

const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);

/** 0..1 harmony between two zodiac signs (angle + element). null when either is unknown. */
export const signHarmony = (signA, signB, cfg = DEFAULT_MATCHING_CONFIG.signScore) => {
  const a = ZODIAC_DATA[signA];
  const b = ZODIAC_DATA[signB];
  if (!a || !b) return null;
  const diff = Math.abs(a.index - b.index);
  const distance = Math.min(diff, 12 - diff);
  const aspect = cfg.aspects[distance] ?? 0.1;
  const element =
    a.element === b.element
      ? cfg.elements.same
      : COMPLEMENTARY.has(`${a.element}|${b.element}`)
        ? cfg.elements.complementary
        : cfg.elements.other;
  return cfg.aspectWeight * aspect + cfg.elementWeight * element;
};

/** Kept for backwards compatibility with older imports (0..1). */
export const getAspectScore = (signA, signB) => signHarmony(signA, signB) ?? 0;

export const generateEnergySignature = (profile) => {
  if (!profile || !profile.sunSign || !profile.moonSign) return "Balanced Energy";
  const sun = ZODIAC_DATA[profile.sunSign];
  const moon = ZODIAC_DATA[profile.moonSign];
  if (!sun || !moon) return "Balanced";
  return `${sun.element}-${sun.quality} | ${moon.element}-${moon.quality}`;
};

const norm = (s) => String(s ?? "").toLowerCase().trim();
const STOP = new Set(["that", "this", "with", "from", "your", "they", "them", "their", "have", "will", "into", "about", "more", "than", "when", "what", "which", "while", "often", "feel", "feels"]);
const keywords = (text) =>
  new Set(
    norm(text)
      .split(/[^a-z]+/)
      .filter((w) => w.length > 3 && !STOP.has(w))
  );

const namesOf = (list) => (list || []).map((i) => norm(i?.name ?? i)).filter(Boolean);

/**
 * Normalises a Prisma user (with astrologicalProfile / preferences / Lifestyle) into the
 * small shape the scorer needs.
 */
export const toScoringInput = (user) => ({
  id: user.id,
  astro: user.astrologicalProfile || {},
  chart: user.astrologicalProfile?.chart || null,
  loveLanguages: user.preferences?.loveLanguages || [],
  // Hobbies/interests/activities are stored directly on the user; Lifestyle is a legacy fallback
  lifestyle: [
    ...new Set([
      ...namesOf(user.hobbies),
      ...namesOf(user.interests),
      ...namesOf(user.socialActivities),
      ...namesOf(user.Lifestyle?.hobbies),
      ...namesOf(user.Lifestyle?.interests),
    ]),
  ],
  thrive: user.astrologicalProfile?.forMeToThrive || "",
  provide: user.astrologicalProfile?.whatICanProvide || "",
});

const pct = (v) => (v === null || v === undefined ? null : Math.round(v * 100));

/** Orbit position derived deterministically from the two ids. */
export const orbitFor = (idA, idB, overall) => {
  const combined = [idA, idB].sort().join("");
  let hash = 0;
  for (let i = 0; i < combined.length; i++) {
    hash = (hash << 5) - hash + combined.charCodeAt(i);
    hash |= 0;
  }
  const jitter = ((Math.abs(hash) % 100) / 100) * 0.6 - 0.3;
  const baseRadius = 1 + 9 * (1 - overall / 100);
  const radius = parseFloat(clamp(baseRadius + jitter, 1, 10).toFixed(2));
  const theta = Math.abs(hash % 360);
  const rad = (theta * Math.PI) / 180;
  return {
    radius,
    theta,
    normalizedX: parseFloat((radius * Math.cos(rad)).toFixed(3)),
    normalizedY: parseFloat((radius * Math.sin(rad)).toFixed(3)),
  };
};

/**
 * Full (internal, un-gated) compatibility between two people. Pure function.
 * Missing data never penalises: pairs lacking a sign are dropped and weights renormalised.
 */
export const scoreMatch = (me, other, config = DEFAULT_MATCHING_CONFIG) => {
  const A = me.astro || {};
  const B = other.astro || {};
  const pairResults = {};
  let weighted = 0;
  let weightSum = 0;

  for (const pair of config.astroPairs) {
    let h;
    if (pair.cross) {
      const h1 = signHarmony(A[pair.a], B[pair.b], config.signScore);
      const h2 = signHarmony(B[pair.a], A[pair.b], config.signScore);
      const vals = [h1, h2].filter((v) => v !== null);
      h = vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : null;
    } else {
      h = signHarmony(A[pair.a], B[pair.b], config.signScore);
    }
    pairResults[pair.key] = pct(h);
    if (h !== null) {
      weighted += h * pair.weight;
      weightSum += pair.weight;
    }
  }
  const astroRatio = weightSum > 0 ? weighted / weightSum : 0; // 0..1

  // Love languages
  const shared = (me.loveLanguages || []).filter((l) => (other.loveLanguages || []).includes(l));
  const loveRatio = clamp((shared.length * config.loveLanguagePointsEach) / 15, 0, 1);

  // Hobbies / interests
  const overlap = me.lifestyle.filter((x) => other.lifestyle.includes(x));
  const lifeRatio = clamp((new Set(overlap).size * config.lifestylePointsEach) / 15, 0, 1);

  // needs fit: what I need vs what they provide (and vice versa)
  const fit = (need, provide) => {
    const n = keywords(need);
    const p = keywords(provide);
    if (!n.size || !p.size) return 0;
    let c = 0;
    for (const w of n) if (p.has(w)) c++;
    return c;
  };
  const fitCount = (fit(me.thrive, other.provide) + fit(other.thrive, me.provide)) / 2;
  const needsRatio = clamp((fitCount * config.needsFitPointsEach) / 10, 0, 1);

  const w = config.weights;
  const wTotal = w.astro + w.loveLanguages + w.lifestyle + w.needsFit || 1;
  const overall = Math.round(
    clamp(
      ((astroRatio * w.astro + loveRatio * w.loveLanguages + lifeRatio * w.lifestyle + needsRatio * w.needsFit) /
        wTotal) *
        100,
      0,
      100
    )
  );

  // Extra planets (Luminary+) from the stored charts
  const extra = {};
  const bodiesA = me.chart?.bodies;
  const bodiesB = other.chart?.bodies;
  if (bodiesA && bodiesB) {
    for (const planet of ["mercury", "jupiter", "saturn", "uranus", "neptune", "pluto"]) {
      const h = signHarmony(bodiesA[planet]?.sign, bodiesB[planet]?.sign, config.signScore);
      if (h !== null) extra[planet] = pct(h);
    }
  }

  const breakdown = {
    overall,
    cosmicCompatibility: Math.round(astroRatio * 100),
    sun: pairResults.sun,
    moon: pairResults.moon,
    rising: pairResults.rising,
    venus: pairResults.venus,
    mars: pairResults.mars,
    sunMoon: pairResults.sunMoon ?? null,
    venusMars: pairResults.venusMars ?? null,
    firstImpressionMatch: pairResults.rising,
    coreIdentityMatch: pairResults.sun,
    emotionalCompatibility: pairResults.moon,
    loveLanguages: Math.round(loveRatio * 100),
    sharedLoveLanguages: shared,
    lifestyle: Math.round(lifeRatio * 100),
    sharedInterests: [...new Set(overlap)],
    needsFit: Math.round(needsRatio * 100),
    extraPlanets: extra,
  };

  return { score: overall, breakdown };
};

// ---------------------------------------------------------------------------
// House overlays (Divine Oracle)
// ---------------------------------------------------------------------------
export const HOUSE_MEANING = {
  1: "identity and first impressions",
  2: "values, security and resources",
  3: "communication and everyday connection",
  4: "home, family and emotional roots",
  5: "romance, play and creative joy",
  6: "daily routines and service",
  7: "committed partnership",
  8: "deep intimacy, transformation and shared resources",
  9: "growth, beliefs and shared adventures",
  10: "ambition, public life and long-term direction",
  11: "friendship, community and shared hopes",
  12: "the subconscious, healing and karmic bonds",
};
const KARMIC_HOUSES = new Set([7, 8, 12]);

export const calculateHouseOverlays = (chartA, chartB) => {
  if (!chartA?.houses || !chartB?.houses) {
    return { available: false, reason: "Both people need birth time and birth location for house overlays." };
  }
  const planets = ["sun", "moon", "venus", "mars"];
  const lay = (from, toHouses) =>
    planets
      .map((p) => {
        const lon = from.bodies?.[p]?.longitude;
        const house = houseForLongitude(toHouses, lon);
        return house ? { planet: p, house, meaning: HOUSE_MEANING[house], karmic: KARMIC_HOUSES.has(house) } : null;
      })
      .filter(Boolean);
  const yourPlanetsInTheirHouses = lay(chartA, chartB.houses);
  const theirPlanetsInYourHouses = lay(chartB, chartA.houses);
  const highlights = [...yourPlanetsInTheirHouses.map((x) => ({ ...x, direction: "you→them" })), ...theirPlanetsInYourHouses.map((x) => ({ ...x, direction: "them→you" }))]
    .filter((x) => x.karmic || x.house === 5)
    .map((x) => `${cap(x.planet)} (${x.direction}) lands in house ${x.house}: ${x.meaning}.`);
  return { available: true, yourPlanetsInTheirHouses, theirPlanetsInYourHouses, highlights };
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------------------
// Tier gating — the single place that decides what a viewer may see
// ---------------------------------------------------------------------------
const ALWAYS = ["overall"];
const ALIASES = { rising: ["firstImpressionMatch"], sun: ["coreIdentityMatch"], moon: ["emotionalCompatibility"] };

/**
 * Returns the breakdown a given tier may see, plus a list of locked features so the app can
 * render an upgrade prompt. `tierKey` is a key of TIERS.
 */
export const shapeBreakdownForTier = (breakdown, tierKey = "FREE", { includeHouseOverlays } = {}) => {
  const tier = TIERS[tierKey] || TIERS.FREE;
  const out = {};
  for (const k of ALWAYS) out[k] = breakdown[k];
  for (const s of tier.scores) {
    out[s] = breakdown[s] ?? null;
    for (const alias of ALIASES[s] || []) out[alias] = breakdown[alias] ?? null;
  }
  if (tier.details) {
    out.cosmicCompatibility = breakdown.cosmicCompatibility;
    out.loveLanguages = breakdown.loveLanguages;
    out.sharedLoveLanguages = breakdown.sharedLoveLanguages;
    out.lifestyle = breakdown.lifestyle;
    out.sharedInterests = breakdown.sharedInterests;
    out.needsFit = breakdown.needsFit;
  }
  if (tier.crossAspects) {
    out.sunMoon = breakdown.sunMoon;
    out.venusMars = breakdown.venusMars;
  }
  if (tier.extraPlanets.length) {
    out.extraPlanets = Object.fromEntries(
      Object.entries(breakdown.extraPlanets || {}).filter(([k]) => tier.extraPlanets.includes(k))
    );
  }
  if (tier.houseOverlays && includeHouseOverlays) out.houseOverlays = includeHouseOverlays;

  const locked = [];
  if (!tier.scores.includes("venus")) locked.push("venus");
  if (!tier.scores.includes("mars")) locked.push("mars");
  if (!tier.details) locked.push("details");
  if (!tier.crossAspects) locked.push("sunMoon", "venusMars");
  if (!tier.extraPlanets.length) locked.push("extraPlanets");
  if (!tier.houseOverlays) locked.push("houseOverlays");
  return { breakdown: out, locked };
};

/** Deterministic one-liner used when the AI explanation is not available/unlocked. */
export const templateExplanation = (me, other, breakdown) => {
  const candidates = [
    ["Sun", me.astro?.sunSign, other.astro?.sunSign, breakdown.sun],
    ["Moon", me.astro?.moonSign, other.astro?.moonSign, breakdown.moon],
    ["Rising", me.astro?.risingSign, other.astro?.risingSign, breakdown.rising],
  ].filter((c) => c[1] && c[2] && c[3] !== null);
  if (!candidates.length) return `Your connection scores ${breakdown.overall}% based on shared interests and values.`;
  candidates.sort((x, y) => y[3] - x[3]);
  const [planet, mine, theirs, score] = candidates[0];
  return `Your strongest link is ${planet}: your ${mine} meets their ${theirs} (${score}% in harmony). Overall compatibility is ${breakdown.overall}%.`;
};
