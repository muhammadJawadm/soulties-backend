import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import { parsePagination, pageMeta } from "../utils/pagination.util.js";
import { auditLog } from "../utils/audit.util.js";
import { notifyUser } from "../services/notify.service.js";

const userBrief = { id: true, email: true, status: true, profile: { select: { fullName: true, profileImage: true } } };

/**
 * List user reports. ?status=OPEN|REVIEWING|RESOLVED|DISMISSED  ?reportedUserId=
 */
export const listReports = async (req, res) => {
  try {
    const pg = parsePagination(req.query);
    const where = {
      ...(req.query.status && { status: String(req.query.status).toUpperCase() }),
      ...(req.query.reportedUserId && { reportedUserId: String(req.query.reportedUserId) }),
    };
    const [rows, total] = await Promise.all([
      prisma.userReport.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: pg.skip,
        take: pg.take,
        include: { reporter: { select: userBrief }, reportedUser: { select: userBrief } },
      }),
      prisma.userReport.count({ where }),
    ]);
    return res.status(200).json({ success: true, message: "Reports fetched successfully", data: rows, meta: pageMeta(pg, total) });
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch reports");
  }
};

/**
 * Resolve / dismiss / mark a report as under review.
 * Body: { status: REVIEWING|RESOLVED|DISMISSED, resolution?, userAction?: "SUSPEND"|"BAN"|"REINSTATE" }
 */
export const updateReport = async (req, res) => {
  try {
    const { status, resolution, userAction } = req.body || {};
    if (!["REVIEWING", "RESOLVED", "DISMISSED"].includes(status))
      return validationErrorResponse(res, [{ field: "status", message: "status must be REVIEWING, RESOLVED or DISMISSED" }]);
    if (userAction !== undefined && !["SUSPEND", "BAN", "REINSTATE"].includes(userAction))
      return validationErrorResponse(res, [{ field: "userAction", message: "userAction must be SUSPEND, BAN or REINSTATE" }]);

    const report = await prisma.userReport.findUnique({ where: { id: req.params.id } });
    if (!report) return notFoundResponse(res, "Report not found");

    const ops = [
      prisma.userReport.update({
        where: { id: report.id },
        data: {
          status,
          resolution: resolution ? String(resolution).slice(0, 2000) : report.resolution,
          ...(status !== "REVIEWING" && { resolvedAt: new Date(), resolvedBy: req.adminId }),
        },
      }),
    ];
    if (userAction) {
      const newStatus = { SUSPEND: "SUSPENDED", BAN: "BANNED", REINSTATE: "ACTIVE" }[userAction];
      ops.push(
        prisma.user.update({
          where: { id: report.reportedUserId },
          data: { status: newStatus, ...(newStatus !== "ACTIVE" && { tokenVersion: { increment: 1 } }) },
        })
      );
      if (newStatus !== "ACTIVE") ops.push(prisma.userToken.deleteMany({ where: { userId: report.reportedUserId } }));
    }
    const [updated] = await prisma.$transaction(ops);
    auditLog(req, "REPORT_UPDATED", `${report.id} → ${status}${userAction ? ` / user ${userAction}` : ""}`);
    return successResponse(res, updated, "Report updated successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update report");
  }
};

/**
 * Change an account's status. Body: { status: ACTIVE|SUSPENDED|BANNED, reason? }
 */
export const setUserStatus = async (req, res) => {
  try {
    const { status, reason } = req.body || {};
    if (!["ACTIVE", "SUSPENDED", "BANNED"].includes(status))
      return validationErrorResponse(res, [{ field: "status", message: "status must be ACTIVE, SUSPENDED or BANNED" }]);
    const user = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, email: true } });
    if (!user) return notFoundResponse(res, "User not found");

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { status, ...(status !== "ACTIVE" && { tokenVersion: { increment: 1 } }) },
      }),
      ...(status !== "ACTIVE" ? [prisma.userToken.deleteMany({ where: { userId: user.id } })] : []),
    ]);
    auditLog(req, "USER_STATUS_CHANGED", `${user.email} → ${status}${reason ? `: ${String(reason).slice(0, 300)}` : ""}`);
    return successResponse(res, { id: user.id, status }, "User status updated");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update user status");
  }
};

/**
 * Moderate user-generated content. Body: { bio?: true, profileImage?: true, photos?: true }
 */
export const clearUserContent = async (req, res) => {
  try {
    const { bio, profileImage, photos } = req.body || {};
    if (!bio && !profileImage && !photos)
      return validationErrorResponse(res, [{ field: "body", message: "Choose bio, profileImage and/or photos" }]);
    const user = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!user) return notFoundResponse(res, "User not found");

    await prisma.$transaction([
      prisma.userProfile.update({
        where: { userId: user.id },
        data: { ...(bio && { bio: null }), ...((profileImage || photos) && { profileImage: null }), ...(photos && { images: [] }) },
      }),
      ...(photos ? [prisma.userImage.deleteMany({ where: { userId: user.id } })] : []),
    ]);
    notifyUser(user.id, {
      title: "Profile content removed",
      message: "Some of your profile content was removed because it did not follow our community guidelines.",
      event: "content_removed",
    });
    auditLog(req, "USER_CONTENT_CLEARED", `${user.id}: ${[bio && "bio", profileImage && "profileImage", photos && "photos"].filter(Boolean).join(", ")}`);
    return successResponse(res, null, "Content removed");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to remove content");
  }
};

/**
 * Pending verification requests (?status=PENDING by default)
 */
export const listVerifications = async (req, res) => {
  try {
    const pg = parsePagination(req.query);
    const where = { status: String(req.query.status || "PENDING").toUpperCase() };
    const [rows, total] = await Promise.all([
      prisma.verificationRequest.findMany({
        where,
        orderBy: { createdAt: "asc" },
        skip: pg.skip,
        take: pg.take,
        include: { user: { select: { ...userBrief, profile: { select: { fullName: true, profileImage: true, dateOfBirth: true } } } } },
      }),
      prisma.verificationRequest.count({ where }),
    ]);
    return res.status(200).json({ success: true, message: "Verification requests fetched", data: rows, meta: pageMeta(pg, total) });
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch verification requests");
  }
};

/**
 * Approve or reject. Body: { decision: APPROVED|REJECTED, note? }
 */
export const reviewVerification = async (req, res) => {
  try {
    const { decision, note } = req.body || {};
    if (!["APPROVED", "REJECTED"].includes(decision))
      return validationErrorResponse(res, [{ field: "decision", message: "decision must be APPROVED or REJECTED" }]);
    const request = await prisma.verificationRequest.findUnique({ where: { id: req.params.id } });
    if (!request) return notFoundResponse(res, "Verification request not found");
    if (request.status !== "PENDING") return errorResponse(res, "This request was already reviewed", 409);

    await prisma.$transaction([
      prisma.verificationRequest.update({
        where: { id: request.id },
        data: { status: decision, note: note ? String(note).slice(0, 1000) : null, reviewedAt: new Date(), reviewedBy: req.adminId },
      }),
      prisma.user.update({ where: { id: request.userId }, data: { verificationStatus: decision } }),
    ]);
    notifyUser(request.userId, {
      title: decision === "APPROVED" ? "You're verified ✅" : "Verification not approved",
      message:
        decision === "APPROVED"
          ? "Your profile now shows a verified badge."
          : `Your verification was not approved${note ? `: ${String(note).slice(0, 200)}` : "."} You can submit a new photo.`,
      event: "verification",
    });
    auditLog(req, "VERIFICATION_REVIEWED", `${request.id} → ${decision}`);
    return successResponse(res, { id: request.id, status: decision }, "Verification reviewed");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to review verification");
  }
};

/**
 * Mark emails as verified (support tool: members whose code never arrived, or QA/test accounts).
 * Body: { emails: ["a@x.com", "b@x.com"] }  (max 50)
 */
export const verifyEmails = async (req, res) => {
  try {
    const emails = req.body?.emails;
    if (!Array.isArray(emails) || !emails.length || emails.length > 50 || emails.some((e) => typeof e !== "string" || !e.includes("@")))
      return validationErrorResponse(res, [{ field: "emails", message: "emails must be an array of 1-50 email addresses" }]);

    const wanted = [...new Set(emails.map((e) => e.trim().toLowerCase()))];
    const users = await prisma.user.findMany({
      where: { OR: wanted.map((e) => ({ email: { equals: e, mode: "insensitive" } })) },
      select: { id: true, email: true, isVerified: true },
    });
    const toVerify = users.filter((u) => !u.isVerified);
    if (toVerify.length) await prisma.user.updateMany({ where: { id: { in: toVerify.map((u) => u.id) } }, data: { isVerified: true } });

    const found = new Set(users.map((u) => u.email.toLowerCase()));
    auditLog(req, "EMAILS_VERIFIED_BY_ADMIN", toVerify.map((u) => u.email).join(", "));
    return successResponse(
      res,
      {
        verified: toVerify.map((u) => u.email),
        alreadyVerified: users.filter((u) => u.isVerified).map((u) => u.email),
        notFound: wanted.filter((e) => !found.has(e)),
      },
      "Emails verified"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to verify emails");
  }
};
