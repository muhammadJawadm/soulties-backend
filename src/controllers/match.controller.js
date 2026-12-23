import prisma from "../prisma/client.js";
import {
  getTodaysPulls,
  refreshPool,
  buildMatchView,
  areConnected,
  isBlockedBetween,
  scoringUserInclude,
} from "../services/match.service.js";
import { sendEnergySignal, ConnectionError } from "../services/connection.service.js";
import { getUserTier } from "../services/tier.service.js";
import { getPromptOfTheWeek } from "../utils/promptService.utils.js";
import { serializePublicProfile } from "../utils/profileVisibility.util.js";
import { getMatchingConfig } from "../services/appConfig.service.js";
import { logEvent, EVENT } from "../utils/events.util.js";
import { parsePagination, pageMeta } from "../utils/pagination.util.js";
import { errorResponse, notFoundResponse, forbiddenResponse, successResponse, validationErrorResponse } from "../utils/response.util.js";
import { isNonEmptyString } from "../utils/validators.util.js";

const FOCUS = ["sun", "moon", "rising", "venus", "mars"];

const targetInclude = {
  profile: true,
  astrologicalProfile: true,
  privacySettings: true,
  hobbies: { select: { id: true, name: true } },
  interests: { select: { id: true, name: true } },
  socialActivities: { select: { id: true, name: true } },
};

const loadMe = (userId) => prisma.user.findUnique({ where: { id: userId }, include: scoringUserInclude });

/** Compact card used in lists (no AI calls). */
const toCard = async ({ me, candidate, tier, suggestionId, extra = {} }) => {
  const view = await buildMatchView({ meUser: me, candidate, tier });
  return {
    id: suggestionId,
    percentage: view.score,
    orbit: view.orbit,
    energySignature: view.energySignature,
    isBlurred: true,
    tier: view.tier,
    breakdown: view.breakdown,
    lockedFeatures: view.locked,
    suggestedUser: serializePublicProfile(candidate),
    ...extra,
  };
};

/**
 * Today's magnetic pulls (3-5 highlighted connections, refreshed daily).
 *   ?all=true            → the whole ranked pool (paginated)
 *   ?focus=moon|sun|...  → Luminary+ : only people whose <planet> harmonises with yours
 */
export const getUserMatches = async (req, res) => {
  try {
    const userId = req.userId;
    const [me, tier] = await Promise.all([loadMe(userId), getUserTier(userId)]);

    const focus = req.query.focus ? String(req.query.focus).toLowerCase() : null;
    if (focus) {
      if (!FOCUS.includes(focus)) return validationErrorResponse(res, [{ field: "focus", message: `focus must be one of: ${FOCUS.join(", ")}` }]);
      if (!tier.astroFilters)
        return res.status(403).json({ success: false, message: "Astrological filters are available on Luminary Lunar and above", data: { requiredTier: "LUMINARY_LUNAR" } });
    }

    if (req.query.all === "true" || focus) {
      const pg = parsePagination(req.query);
      const cfg = await getMatchingConfig();
      if (!(await prisma.compatibilitySuggestion.count({ where: { userId } }))) await refreshPool(userId);
      const where = { userId, percentage: { gte: cfg.minPoolScore } };
      const suggestions = await prisma.compatibilitySuggestion.findMany({
        where,
        orderBy: { percentage: "desc" },
        ...(focus ? { take: 200 } : { skip: pg.skip, take: pg.take }),
        include: { suggestedUser: { include: targetInclude } },
      });
      let cards = await Promise.all(
        suggestions
          .filter((s) => s.suggestedUser.status === "ACTIVE")
          .map((s) => toCard({ me, candidate: s.suggestedUser, tier, suggestionId: s.id }))
      );
      if (focus) {
        cards = cards
          .filter((c) => (c.breakdown[focus] ?? 0) >= 70)
          .sort((a, b) => b.breakdown[focus] - a.breakdown[focus])
          .slice(0, 20);
      }
      const total = focus ? cards.length : await prisma.compatibilitySuggestion.count({ where });
      return res.status(200).json({ success: true, message: "Matches fetched successfully", data: cards, meta: pageMeta(pg, total) });
    }

    const pulls = await getTodaysPulls(userId);
    const suggestions = await prisma.compatibilitySuggestion.findMany({
      where: { userId, suggestedUserId: { in: pulls.map((p) => p.targetUserId) } },
      select: { id: true, suggestedUserId: true },
    });
    const suggestionIds = new Map(suggestions.map((s) => [s.suggestedUserId, s.id]));

    const cards = await Promise.all(
      pulls.map((p) =>
        toCard({
          me,
          candidate: p.target,
          tier,
          suggestionId: suggestionIds.get(p.targetUserId) ?? p.id,
          extra: { pullId: p.id, rank: p.rank, date: p.date },
        })
      )
    );
    return successResponse(res, cards, "Matches fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch matches");
  }
};

/**
 * Details of one match (:matchId is the suggestion id returned by GET /match)
 */
export const getMatchById = async (req, res) => {
  try {
    const { matchId } = req.params;
    const userId = req.userId;

    const suggestion = await prisma.compatibilitySuggestion.findFirst({
      where: { userId, OR: [{ id: matchId }, { suggestedUserId: matchId }] },
      include: { suggestedUser: { include: targetInclude } },
    });
    if (!suggestion || suggestion.suggestedUser.status !== "ACTIVE") return notFoundResponse(res, "Match not found");
    if (await isBlockedBetween(userId, suggestion.suggestedUserId)) return notFoundResponse(res, "Match not found");

    const [me, tier, connected] = await Promise.all([
      loadMe(userId),
      getUserTier(userId),
      areConnected(userId, suggestion.suggestedUserId),
    ]);
    const view = await buildMatchView({ meUser: me, candidate: suggestion.suggestedUser, tier, suggestionId: suggestion.id });

    return successResponse(
      res,
      {
        id: suggestion.id,
        percentage: view.score,
        description: view.explanation,
        compatibilityBreakdown: view.breakdown,
        lockedFeatures: view.locked,
        tier: view.tier,
        generatedAt: suggestion.generatedAt,
        orbit: view.orbit,
        energySignature: view.energySignature,
        isBlurred: !connected,
        connected,
        suggestedUser: serializePublicProfile(suggestion.suggestedUser, { connected }),
      },
      "Match fetched successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch match");
  }
};

/**
 * Ranked pool with privacy-safe profiles (paginated)
 */
export const getCompatibilitySuggestions = async (req, res) => {
  try {
    const pg = parsePagination(req.query);
    const where = { userId: req.userId };
    const [rows, total] = await Promise.all([
      prisma.compatibilitySuggestion.findMany({
        where,
        orderBy: { percentage: "desc" },
        skip: pg.skip,
        take: pg.take,
        include: { suggestedUser: { include: targetInclude } },
      }),
      prisma.compatibilitySuggestion.count({ where }),
    ]);
    const data = rows
      .filter((r) => r.suggestedUser.status === "ACTIVE")
      .map((r) => ({
        id: r.id,
        percentage: r.percentage,
        description: r.description && !r.description.startsWith("Match:") ? r.description : null,
        generatedAt: r.generatedAt,
        suggestedUser: serializePublicProfile(r.suggestedUser),
      }));
    return res.status(200).json({ success: true, message: "Suggestions fetched successfully", data, meta: pageMeta(pg, total) });
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch suggestions");
  }
};

/**
 * Manually refresh matches (ignored if refreshed in the last 10 minutes — it scans the member pool)
 */
export const generateMatches = async (req, res) => {
  try {
    const newest = await prisma.compatibilitySuggestion.findFirst({
      where: { userId: req.userId },
      orderBy: { generatedAt: "desc" },
      select: { generatedAt: true },
    });
    if (newest && Date.now() - newest.generatedAt.getTime() < 10 * 60 * 1000) {
      return successResponse(res, [], "Matches were refreshed recently; check GET /match for today's pulls");
    }
    await refreshPool(req.userId);
    const pulls = await getTodaysPulls(req.userId);
    return successResponse(res, pulls.map((p) => ({ id: p.id, targetUserId: p.targetUserId, score: p.score, rank: p.rank })), "Matches generated successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to generate matches");
  }
};

/**
 * Answer this week's prompt to reach out. This is an "energy signal": when the other person
 * reaches back, chat unlocks and both answers become the first messages.
 */
export const connectWithResponse = async (req, res) => {
  try {
    const { targetUserId, response } = req.body || {};
    if (!isNonEmptyString(targetUserId, 64) || !isNonEmptyString(response, 1000))
      return errorResponse(res, "targetUserId and response (max 1000 characters) are required", 400);

    const prompt = await getPromptOfTheWeek();
    const { signal, connected } = await sendEnergySignal(req.userId, targetUserId, {
      type: "PROMPT_RESPONSE",
      content: `Question: ${prompt}\n\nAnswer: ${response.trim()}`,
    });
    const match = await prisma.match.findUnique({
      where: { userId_matchedUserId: { userId: req.userId, matchedUserId: targetUserId } },
    });
    return successResponse(
      res,
      { signal, match, connected, chatUnlocked: connected },
      connected ? "It's a match! Chat is unlocked" : "Connection initiated successfully"
    );
  } catch (err) {
    if (err instanceof ConnectionError) return errorResponse(res, err.message, err.status);
    console.error(err);
    return errorResponse(res, "Failed to initiate connection");
  }
};

/**
 * Reveal a candidate's profile (tapped in the orbit). Only people in your pool/pulls can be revealed.
 */
export const revealCandidateProfile = async (req, res) => {
  try {
    const { candidateId } = req.params;
    const userId = req.userId;
    if (candidateId === userId) return forbiddenResponse(res, "That is you");
    if (await isBlockedBetween(userId, candidateId)) return notFoundResponse(res, "Candidate not found");

    const [inPool, inPulls, inMatch] = await Promise.all([
      prisma.compatibilitySuggestion.findUnique({ where: { userId_suggestedUserId: { userId, suggestedUserId: candidateId } }, select: { id: true } }),
      prisma.dailyPull.findFirst({ where: { userId, targetUserId: candidateId }, select: { id: true } }),
      prisma.match.findFirst({ where: { OR: [{ userId, matchedUserId: candidateId }, { userId: candidateId, matchedUserId: userId }] }, select: { id: true } }),
    ]);
    if (!inPool && !inPulls && !inMatch) return notFoundResponse(res, "Candidate not found");

    const candidate = await prisma.user.findUnique({ where: { id: candidateId }, include: { ...targetInclude, ...{ Lifestyle: { include: { hobbies: true, interests: true } } } } });
    if (!candidate || candidate.status !== "ACTIVE") return notFoundResponse(res, "Candidate not found");

    const [me, tier, connected, prompt] = await Promise.all([
      loadMe(userId),
      getUserTier(userId),
      areConnected(userId, candidateId),
      getPromptOfTheWeek(),
    ]);
    const view = await buildMatchView({ meUser: me, candidate, tier, suggestionId: inPool?.id ?? null });
    logEvent(userId, EVENT.PROFILE_REVEALED, { targetUserId: candidateId });

    return successResponse(
      res,
      {
        ...serializePublicProfile(candidate, { connected }),
        prompt,
        message: connected ? "You are connected — say hello!" : "Answer Question to Connect with User",
        connected,
        compatibilityBreakdown: view.breakdown,
        compatibilityScore: view.score,
        lockedFeatures: view.locked,
        tier: view.tier,
        orbit: view.orbit,
      },
      "Candidate profile revealed successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to reveal candidate profile");
  }
};
