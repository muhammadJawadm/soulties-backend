/**
 * Subscription tiers (from the "Soul Ties — Connecting System" document).
 * Capabilities are enforced server-side: the API never returns data a tier has not unlocked.
 */
export const TIERS = {
  FREE: {
    key: "FREE",
    rank: 0,
    label: "Freemium",
    // compatibility scores that are visible
    scores: ["sun", "moon", "rising"],
    details: false, // per-pair details, love-language / lifestyle breakdown
    aiExplanation: false,
    extraPlanets: [],
    crossAspects: false, // Sun-Moon and Venus-Mars chemistry
    houseOverlays: false,
    astroFilters: false,
  },
  COSMIC_ALCHEMIST: {
    key: "COSMIC_ALCHEMIST",
    rank: 1,
    label: "Cosmic Alchemist",
    scores: ["sun", "moon", "rising", "venus"],
    details: true,
    aiExplanation: true,
    extraPlanets: [],
    crossAspects: false,
    houseOverlays: false,
    astroFilters: false,
  },
  LUMINARY_LUNAR: {
    key: "LUMINARY_LUNAR",
    rank: 2,
    label: "Luminary Lunar",
    scores: ["sun", "moon", "rising", "venus", "mars"],
    details: true,
    aiExplanation: true,
    extraPlanets: ["mercury", "jupiter", "saturn", "uranus", "neptune", "pluto"],
    crossAspects: true,
    houseOverlays: false,
    astroFilters: true,
  },
  DIVINE_ORACLE: {
    key: "DIVINE_ORACLE",
    rank: 3,
    label: "Divine Oracle",
    scores: ["sun", "moon", "rising", "venus", "mars"],
    details: true,
    aiExplanation: true,
    extraPlanets: ["mercury", "jupiter", "saturn", "uranus", "neptune", "pluto"],
    crossAspects: true,
    houseOverlays: true,
    astroFilters: true,
  },
};

export const TIER_ORDER = ["FREE", "COSMIC_ALCHEMIST", "LUMINARY_LUNAR", "DIVINE_ORACLE"];

/** Maps a SubscriptionPlan row to a tier key. features.tier wins, then the plan name. */
export const tierKeyForPlan = (plan) => {
  if (!plan) return "FREE";
  const explicit = plan.features && typeof plan.features === "object" ? plan.features.tier : null;
  if (explicit && TIERS[String(explicit).toUpperCase()]) return String(explicit).toUpperCase();
  const name = String(plan.name || "").toLowerCase();
  if (name.includes("oracle")) return "DIVINE_ORACLE";
  if (name.includes("luminary")) return "LUMINARY_LUNAR";
  if (name.includes("alchemist")) return "COSMIC_ALCHEMIST";
  return "FREE";
};

/** Plans to seed. Prices come from the client document. */
export const DEFAULT_PLANS = [
  {
    name: "Cosmic Alchemist",
    price: "11.11",
    duration: "monthly",
    description: "Sun, Moon, Rising and Venus compatibility scores and details.",
    features: { tier: "COSMIC_ALCHEMIST", highlights: ["Venus compatibility", "Match details", "AI compatibility insight"] },
  },
  {
    name: "Luminary Lunar",
    price: "22.22",
    duration: "monthly",
    description: "All planetary pathways, deeper matching details and orbit filters.",
    features: { tier: "LUMINARY_LUNAR", highlights: ["All planetary pathways", "Venus–Mars chemistry", "Orbit filters"] },
  },
  {
    name: "Divine Oracle",
    price: "33.33",
    duration: "monthly",
    description: "Everything in Luminary Lunar plus house overlays for karmic and destiny insights.",
    features: { tier: "DIVINE_ORACLE", highlights: ["House overlays", "Karmic & destiny insights", "All filters"] },
  },
];
