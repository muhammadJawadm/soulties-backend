import { ReportReason } from "@prisma/client";
import prisma from "../prisma/client.js";
import env from "../config/env.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import { isNonEmptyString } from "../utils/validators.util.js";
import { logEvent, EVENT } from "../utils/events.util.js";

/**
 * Block a user. They disappear from each other's matches, pulls, profiles and chat.
 * Body: { userId }
 */
export const blockUser = async (req, res) => {
  try {
    const { userId } = req.body || {};
    if (!isNonEmptyString(userId, 64)) return validationErrorResponse(res, [{ field: "userId", message: "userId is required" }]);
    if (userId === req.userId) return errorResponse(res, "You cannot block yourself", 400);
    const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!target) return notFoundResponse(res, "User not found");

    const today = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()));
    await prisma.$transaction([
      prisma.block.upsert({
        where: { blockerId_blockedId: { blockerId: req.userId, blockedId: userId } },
        update: {},
        create: { blockerId: req.userId, blockedId: userId },
      }),
      prisma.compatibilitySuggestion.deleteMany({
        where: { OR: [{ userId: req.userId, suggestedUserId: userId }, { userId, suggestedUserId: req.userId }] },
      }),
      prisma.dailyPull.deleteMany({
        where: { date: { gte: today }, OR: [{ userId: req.userId, targetUserId: userId }, { userId, targetUserId: req.userId }] },
      }),
    ]);
    logEvent(req.userId, EVENT.BLOCKED, { targetUserId: userId });
    return successResponse(res, null, "User blocked");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to block user");
  }
};

export const unblockUser = async (req, res) => {
  try {
    await prisma.block.deleteMany({ where: { blockerId: req.userId, blockedId: req.params.userId } });
    return successResponse(res, null, "User unblocked");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to unblock user");
  }
};

export const getBlockedUsers = async (req, res) => {
  try {
    const rows = await prisma.block.findMany({
      where: { blockerId: req.userId },
      orderBy: { createdAt: "desc" },
      select: {
        createdAt: true,
        blocked: { select: { id: true, profile: { select: { fullName: true, profileImage: true } } } },
      },
    });
    return successResponse(res, rows, "Blocked users fetched");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch blocked users");
  }
};

/**
 * Report a user. Body: { userId, reason, details? }
 * Enough independent reports (REPORT_AUTO_SUSPEND_THRESHOLD distinct reporters) auto-suspend the
 * account pending admin review; admins can reinstate it.
 */
export const reportUser = async (req, res) => {
  try {
    const { userId, reason, details } = req.body || {};
    const errors = [];
    if (!isNonEmptyString(userId, 64)) errors.push({ field: "userId", message: "userId is required" });
    if (!Object.values(ReportReason).includes(reason))
      errors.push({ field: "reason", message: `reason must be one of: ${Object.values(ReportReason).join(", ")}` });
    if (details !== undefined && details !== null && (typeof details !== "string" || details.length > 2000))
      errors.push({ field: "details", message: "details must be 2000 characters or fewer" });
    if (errors.length) return validationErrorResponse(res, errors);
    if (userId === req.userId) return errorResponse(res, "You cannot report yourself", 400);

    const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, status: true } });
    if (!target) return notFoundResponse(res, "User not found");

    const existing = await prisma.userReport.findUnique({
      where: { reporterId_reportedUserId_reason: { reporterId: req.userId, reportedUserId: userId, reason } },
      select: { id: true },
    });
    if (existing) return errorResponse(res, "You have already reported this user for that reason", 409);

    const report = await prisma.userReport.create({
      data: { reporterId: req.userId, reportedUserId: userId, reason, details: details || null },
      select: { id: true, reason: true, status: true, createdAt: true },
    });
    logEvent(req.userId, EVENT.REPORTED, { targetUserId: userId, metadata: { reason } });

    // Auto-protection against abusive accounts
    const reporters = await prisma.userReport.findMany({
      where: { reportedUserId: userId, status: { in: ["OPEN", "REVIEWING"] } },
      distinct: ["reporterId"],
      select: { reporterId: true },
    });
    if (target.status === "ACTIVE" && reporters.length >= env.REPORT_AUTO_SUSPEND_THRESHOLD) {
      await prisma.$transaction([
        prisma.user.update({ where: { id: userId }, data: { status: "SUSPENDED", tokenVersion: { increment: 1 } } }),
        prisma.userToken.deleteMany({ where: { userId } }),
      ]);
    }

    // Reporting also blocks, so the reporter is protected immediately
    await prisma.block.upsert({
      where: { blockerId_blockedId: { blockerId: req.userId, blockedId: userId } },
      update: {},
      create: { blockerId: req.userId, blockedId: userId },
    });
    return successResponse(res, report, "Report submitted. Thank you for keeping Soul Ties safe.", 201);
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to submit report");
  }
};

export const getReportReasons = (_req, res) => successResponse(res, Object.values(ReportReason), "Report reasons fetched");
