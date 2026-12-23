import prisma from "../prisma/client.js";
import env from "../config/env.js";
import { getMatchingConfig } from "./appConfig.service.js";
import {
  scoreMatch,
  toScoringInput,
  orbitFor,
  generateEnergySignature,
  shapeBreakdownForTier,
  calculateHouseOverlays,
  templateExplanation,
} from "../utils/matchScoring.util.js";
import { calculateAge } from "../utils/age.util.js";
import { haversineKm } from "../utils/geo.util.js";
import { generateCompatibilityExplanation } from "../utils/openai.util.js";
import { logEvent, EVENT } from "../utils/events.util.js";

export const startOfTodayUtc = (now = new Date()) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

export const isPlaceholderDescription = (d) => !d || String(d).startsWith("Match:");

const scoringInclude = {
  astrologicalProfile: true,
  preferences: true,
  hobbies: true,
  interests: true,
  socialActivities: true,
  Lifestyle: { include: { hobbies: true, interests: true } },
  profile: true,
};

// ---------------------------------------------------------------------------
// Pure helpers (unit-tested)
// ---------------------------------------------------------------------------

/** 0..1 "how alive is this user" — recency of activity + recent outgoing signals. */
export const activityScore = ({ lastActiveAt, recentSignals = 0 }, now = new Date()) => {
  let recency = 0.05;
  if (lastActiveAt) {
    const days = (now.getTime() - new Date(lastActiveAt).getTime()) / 86400000;
    recency = days <= 1 ? 1 : days <= 3 ? 0.8 : days <= 7 ? 0.6 : days <= 14 ? 0.35 : days <= 30 ? 0.15 : 0.05;
  }
  return Math.min(recency + Math.min(recentSignals, 5) * 0.04, 1);
};

/** Compatibility stays the truth; activity only re-orders who is *highlighted* today. */
export const adjustedScore = (score, activity, engagementWeight) =>
  score * (1 - engagementWeight + engagementWeight * activity);

const sameGender = (a, b) => String(a ?? "").toLowerCase().trim() === String(b ?? "").toLowerCase().trim();
export const wantsGender = (interestedIn, gender) =>
  !interestedIn?.length || interestedIn.some((g) => sameGender(g, gender));

export const ageWithin = (age, min, max) =>
  age !== null && (min == null || age >= min) && (max == null || age <= max);

const yearsAgo = (years, now = new Date()) => {
  const d = new Date(Date.UTC(now.getUTCFullYear() - years, now.getUTCMonth(), now.getUTCDate()));
  return d;
};

// ---------------------------------------------------------------------------
// Blocking helpers
// ---------------------------------------------------------------------------
export const getBlockedIds = async (userId) => {
  const rows = await prisma.block.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return new Set(rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId)));
};

export const isBlockedBetween = async (a, b) => {
  const hit = await prisma.block.findFirst({
    where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] },
    select: { id: true },
  });
  return Boolean(hit);
};

export const areConnected = async (a, b) => {
  const hit = await prisma.match.findFirst({
    where: {
      status: "CONNECTED",
      OR: [
        { userId: a, matchedUserId: b },
        { userId: b, matchedUserId: a },
      ],
    },
    select: { id: true },
  });
  return Boolean(hit);
};

// ---------------------------------------------------------------------------
// Candidate pool  (CompatibilitySuggestion = per-user ranked pool)
// ---------------------------------------------------------------------------
export const refreshPool = async (userId) => {
  const cfg = await getMatchingConfig();
  const me = await prisma.user.findUnique({ where: { id: userId }, include: scoringInclude });
  if (!me?.astrologicalProfile?.sunSign || !me.profile) return [];

  const myAge = calculateAge(me.profile.dateOfBirth);
  const prefs = me.preferences || {};
  const minAge = prefs.minAge ?? env.MIN_AGE;
  const maxAge = prefs.maxAge ?? 100;
  const excluded = await getBlockedIds(userId);
  excluded.add(userId);

  const candidates = await prisma.user.findMany({
    where: {
      id: { notIn: [...excluded] },
      status: "ACTIVE",
      isOnboarded: true,
      astrologicalProfile: { is: { sunSign: { not: null } } },
      profile: {
        is: {
          dateOfBirth: { lte: yearsAgo(Math.max(minAge, env.MIN_AGE)), gte: yearsAgo(maxAge + 1) },
        },
      },
    },
    include: scoringInclude,
    orderBy: { lastActiveAt: { sort: "desc", nulls: "last" } },
    take: cfg.candidateLimit,
  });

  const mineInput = toScoringInput(me);
  const scored = [];
  for (const c of candidates) {
    // They must also be open to someone like me (age + gender)
    const cp = c.preferences || {};
    if (!ageWithin(myAge, cp.minAge, cp.maxAge)) continue;
    if (!wantsGender(prefs.interestedIn, c.profile?.gender)) continue;
    if (!wantsGender(cp.interestedIn, me.profile.gender)) continue;

    // Distance only applies when both sides share coordinates
    const km = haversineKm(me.profile.latitude, me.profile.longitude, c.profile?.latitude, c.profile?.longitude);
    if (km !== null) {
      if (prefs.maxDistance != null && km > prefs.maxDistance) continue;
      if (cp.maxDistance != null && km > cp.maxDistance) continue;
    }

    const { score, breakdown } = scoreMatch(mineInput, toScoringInput(c), cfg);
    if (score < cfg.minPoolScore) continue;
    scored.push({ userId: c.id, score, breakdown });
  }
  scored.sort((a, b) => b.score - a.score);
  const pool = scored.slice(0, cfg.poolSize);

  await prisma.$transaction([
    prisma.compatibilitySuggestion.deleteMany({
      where: { userId, suggestedUserId: { notIn: pool.map((p) => p.userId) } },
    }),
    ...pool.map((m) =>
      prisma.compatibilitySuggestion.upsert({
        where: { userId_suggestedUserId: { userId, suggestedUserId: m.userId } },
        update: { percentage: m.score, generatedAt: new Date() },
        create: { userId, suggestedUserId: m.userId, percentage: m.score, description: null },
      })
    ),
  ]);
  return pool;
};

// ---------------------------------------------------------------------------
// Daily "magnetic pulls": 3-5 highlighted connections, refreshed every 24h
// ---------------------------------------------------------------------------
const pullInclude = {
  target: {
    include: {
      profile: true,
      astrologicalProfile: true,
      privacySettings: true,
      hobbies: { select: { id: true, name: true } },
      interests: { select: { id: true, name: true } },
      socialActivities: { select: { id: true, name: true } },
    },
  },
};

const selectTodaysPulls = async (userId, cfg, today) => {
  const suggestions = await prisma.compatibilitySuggestion.findMany({
    where: { userId, percentage: { gte: cfg.minPoolScore } },
    select: {
      percentage: true,
      suggestedUserId: true,
      suggestedUser: { select: { id: true, status: true, lastActiveAt: true } },
    },
  });
  if (!suggestions.length) return [];

  const ids = suggestions.map((s) => s.suggestedUserId);
  const blocked = await getBlockedIds(userId);
  const [connected, recent, signalCounts] = await Promise.all([
    prisma.match.findMany({
      where: {
        status: "CONNECTED",
        OR: [
          { userId, matchedUserId: { in: ids } },
          { matchedUserId: userId, userId: { in: ids } },
        ],
      },
      select: { userId: true, matchedUserId: true },
    }),
    prisma.dailyPull.findMany({
      where: {
        userId,
        date: { gte: new Date(today.getTime() - cfg.repeatCooldownDays * 86400000), lt: today },
      },
      select: { targetUserId: true },
    }),
    prisma.energySignal.groupBy({
      by: ["senderId"],
      where: { senderId: { in: ids }, createdAt: { gte: new Date(Date.now() - 14 * 86400000) } },
      _count: { _all: true },
    }),
  ]);
  const connectedIds = new Set(connected.map((m) => (m.userId === userId ? m.matchedUserId : m.userId)));
  const recentIds = new Set(recent.map((r) => r.targetUserId));
  const signals = new Map(signalCounts.map((s) => [s.senderId, s._count._all]));

  const eligible = suggestions
    .filter(
      (s) =>
        s.suggestedUser.status === "ACTIVE" && !blocked.has(s.suggestedUserId) && !connectedIds.has(s.suggestedUserId)
    )
    .map((s) => ({
      userId: s.suggestedUserId,
      score: s.percentage,
      adjusted: adjustedScore(
        s.percentage,
        activityScore({ lastActiveAt: s.suggestedUser.lastActiveAt, recentSignals: signals.get(s.suggestedUserId) || 0 }),
        cfg.engagementWeight
      ),
      recentlyShown: recentIds.has(s.suggestedUserId),
    }));

  // Prefer people not shown this past week; fall back to repeats if the pool is small
  eligible.sort((a, b) => Number(a.recentlyShown) - Number(b.recentlyShown) || b.adjusted - a.adjusted);
  const fresh = eligible.filter((e) => !e.recentlyShown);
  const picks = (fresh.length >= env.MATCHES_PER_DAY ? fresh : eligible).slice(0, env.MATCHES_PER_DAY);
  return picks;
};

export const getTodaysPulls = async (userId) => {
  const cfg = await getMatchingConfig();
  const today = startOfTodayUtc();

  let pulls = await prisma.dailyPull.findMany({
    where: { userId, date: today },
    orderBy: { rank: "asc" },
    include: pullInclude,
  });
  if (pulls.length) return pulls;

  const poolCount = await prisma.compatibilitySuggestion.count({ where: { userId } });
  const newest = poolCount
    ? await prisma.compatibilitySuggestion.findFirst({ where: { userId }, orderBy: { generatedAt: "desc" }, select: { generatedAt: true } })
    : null;
  if (!poolCount || !newest || Date.now() - newest.generatedAt.getTime() > 24 * 3600 * 1000) {
    await refreshPool(userId);
  }

  const picks = await selectTodaysPulls(userId, cfg, today);
  if (!picks.length) return [];
  await prisma.dailyPull.createMany({
    data: picks.map((p, i) => ({ userId, targetUserId: p.userId, date: today, rank: i + 1, score: p.score })),
    skipDuplicates: true,
  });
  pulls = await prisma.dailyPull.findMany({
    where: { userId, date: today },
    orderBy: { rank: "asc" },
    include: pullInclude,
  });
  for (const p of pulls) logEvent(userId, EVENT.PULL_SHOWN, { targetUserId: p.targetUserId, metadata: { rank: p.rank, score: p.score } });
  return pulls;
};

export const refreshPoolAndPulls = async (userId) => {
  await refreshPool(userId);
  return getTodaysPulls(userId);
};

// ---------------------------------------------------------------------------
// Detailed, tier-gated view of one pairing
// ---------------------------------------------------------------------------
export const buildMatchView = async ({ meUser, candidate, tier, suggestionId = null, persistExplanation = true }) => {
  const cfg = await getMatchingConfig();
  const me = toScoringInput(meUser);
  const other = toScoringInput(candidate);
  const { score, breakdown } = scoreMatch(me, other, cfg);

  const overlays = tier.houseOverlays ? calculateHouseOverlays(me.chart, other.chart) : null;
  const { breakdown: shaped, locked } = shapeBreakdownForTier(breakdown, tier.key, {
    includeHouseOverlays: overlays,
  });

  let explanation = templateExplanation(me, other, breakdown);
  if (tier.aiExplanation && suggestionId) {
    const row = await prisma.compatibilitySuggestion.findUnique({ where: { id: suggestionId }, select: { description: true } });
    if (!isPlaceholderDescription(row?.description)) {
      explanation = row.description;
    } else {
      const ai = await generateCompatibilityExplanation(meUser, candidate, breakdown, score);
      if (ai) {
        explanation = ai;
        if (persistExplanation) {
          await prisma.compatibilitySuggestion
            .update({ where: { id: suggestionId }, data: { description: ai } })
            .catch(() => {});
        }
      }
    }
  }

  return {
    score,
    tier: tier.key,
    breakdown: shaped,
    locked,
    explanation,
    orbit: orbitFor(meUser.id, candidate.id, score),
    energySignature: generateEnergySignature(candidate.astrologicalProfile || {}),
  };
};

export const scoringUserInclude = scoringInclude;
