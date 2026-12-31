/**
 * Default matching rules. Everything here can be overridden at runtime through the
 * `matching` row of the AppConfig table (admin API: PUT /admin/config/matching),
 * so an astrologer can tune weights without a deploy.
 */
export const DEFAULT_MATCHING_CONFIG = {
  version: 1,

  // How the final 0-100 score is composed (relative weights, normalised automatically)
  weights: {
    astro: 60,
    loveLanguages: 15,
    lifestyle: 15,
    needsFit: 10, // "for me to thrive" ↔ "what I can provide"
  },

  // Planet pairs that make up the astrology part. `cross` pairs compare one person's
  // planet with the other's different planet (both directions averaged).
  astroPairs: [
    { key: "sun", a: "sunSign", b: "sunSign", weight: 18 },
    { key: "moon", a: "moonSign", b: "moonSign", weight: 14 },
    { key: "rising", a: "risingSign", b: "risingSign", weight: 10 },
    { key: "venus", a: "venusSign", b: "venusSign", weight: 8 },
    { key: "mars", a: "marsSign", b: "marsSign", weight: 4 },
    { key: "sunMoon", a: "sunSign", b: "moonSign", weight: 10, cross: true },
    { key: "venusMars", a: "venusSign", b: "marsSign", weight: 10, cross: true },
  ],

  // How two signs relate: blend of angle (aspect) and element harmony
  signScore: {
    aspectWeight: 0.65,
    elementWeight: 0.35,
    // keyed by the shortest distance (0-6) between the two signs
    aspects: { 0: 1.0, 1: 0.1, 2: 0.7, 3: 0.3, 4: 0.9, 5: 0.1, 6: 0.5 },
    elements: { same: 1.0, complementary: 0.75, other: 0.35 },
  },

  loveLanguagePointsEach: 5,
  lifestylePointsEach: 3,
  needsFitPointsEach: 2,

  // Pool + daily selection
  minPoolScore: 20,
  poolSize: 50,
  candidateLimit: 2000,
  repeatCooldownDays: 7,
  engagementWeight: 0.25, // 0 = ignore activity, 1 = activity dominates
};

const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
export const deepMerge = (base, override) => {
  if (!isObj(override)) return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(override)) {
    out[k] = isObj(v) && isObj(base[k]) ? deepMerge(base[k], v) : v;
  }
  return out;
};

/** Validates an admin-supplied override. Returns an array of problems (empty = ok). */
export const validateMatchingOverride = (o) => {
  const problems = [];
  if (!isObj(o)) return ["body must be an object"];
  const num = (v, name, min = 0, max = 1000) => {
    if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max)
      problems.push(`${name} must be a number between ${min} and ${max}`);
  };
  if (o.weights !== undefined) {
    if (!isObj(o.weights)) problems.push("weights must be an object");
    else for (const [k, v] of Object.entries(o.weights)) {
      if (!(k in DEFAULT_MATCHING_CONFIG.weights)) problems.push(`unknown weight "${k}"`);
      else num(v, `weights.${k}`, 0, 100);
    }
  }
  if (o.astroPairs !== undefined) {
    if (!Array.isArray(o.astroPairs)) problems.push("astroPairs must be an array");
    else {
      const signKeys = ["sunSign", "moonSign", "risingSign", "venusSign", "marsSign"];
      o.astroPairs.forEach((p, i) => {
        if (!isObj(p) || !p.key) return problems.push(`astroPairs[${i}] needs a key`);
        if (!signKeys.includes(p.a) || !signKeys.includes(p.b)) problems.push(`astroPairs[${i}] a/b must be one of ${signKeys.join(", ")}`);
        num(p.weight, `astroPairs[${i}].weight`, 0, 100);
      });
    }
  }
  for (const k of ["minPoolScore", "poolSize", "candidateLimit", "repeatCooldownDays"]) {
    if (o[k] !== undefined) num(o[k], k, 0, 100000);
  }
  if (o.engagementWeight !== undefined) num(o.engagementWeight, "engagementWeight", 0, 1);
  if (o.signScore !== undefined && !isObj(o.signScore)) problems.push("signScore must be an object");
  return problems;
};
