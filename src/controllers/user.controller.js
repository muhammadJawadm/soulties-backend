import prisma from "../prisma/client.js";
import { hashPassword, comparePassword } from "../utils/password.util.js";
import { ZodiacSign } from "@prisma/client";
import env from "../config/env.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import { getUserTier } from "../services/tier.service.js";
import { buildMatchView, isBlockedBetween, areConnected, scoringUserInclude } from "../services/match.service.js";
import { runPostProfileTasksInBackground } from "../services/astro.service.js";
import { serializePublicProfile } from "../utils/profileVisibility.util.js";
import { OTP_PURPOSE, sendOtp } from "../services/otp.service.js";
import { issueUserSession } from "../utils/token.util.js";
import { parsePagination, pageMeta } from "../utils/pagination.util.js";
import { calculateAge, parseDob } from "../utils/age.util.js";
import { parseTime } from "../utils/astrologyCalculator.util.js";
import {
  isEmail,
  isPhone,
  normalizeEmail,
  normalizePhone,
  passwordError,
  isNonEmptyString,
} from "../utils/validators.util.js";
import { getStripe } from "../utils/stripe.util.js";

/**
 * Get all users (admin staff only) — paginated, searchable: ?q=&status=&page=&limit=
 */
export const getAllUsers = async (req, res) => {
  try {
    const pg = parsePagination(req.query);
    const { q, status } = req.query;
    const where = {
      ...(status && { status: String(status).toUpperCase() }),
      ...(q && {
        OR: [
          { email: { contains: String(q), mode: "insensitive" } },
          { profile: { fullName: { contains: String(q), mode: "insensitive" } } },
        ],
      }),
    };
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          question: true,
          status: true,
          isVerified: true,
          verificationStatus: true,
          lastActiveAt: true,
          createdAt: true,
          updatedAt: true,
          profile: {
            select: {
              gender: true,
              fullName: true,
              phoneNumber: true,
              dateOfBirth: true,
              country: true,
              profileImage: true,
              bio: true,
            },
          },
          subscription: {
            select: { plan: { select: { name: true, price: true } }, billingCycle: true, planStatus: true },
          },
          _count: { select: { reportsReceived: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: pg.skip,
        take: pg.take,
      }),
      prisma.user.count({ where }),
    ]);
    return res.status(200).json({ success: true, message: "Users fetched successfully", data: users, meta: pageMeta(pg, total) });
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch users");
  }
};

/**
 * Get a user by ID.
 *  - Admin token → full back-office view (no password, no tokens)
 *  - User token  → privacy-filtered public profile + tier-gated compatibility
 */
export const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    if (req.admin) {
      const user = await prisma.user.findUnique({
        where: { id },
        omit: { password: true },
        include: {
          profile: true,
          astrologicalProfile: true,
          preferences: true,
          subscription: { include: { plan: true } },
          privacySettings: true,
          hobbies: true,
          interests: true,
          socialActivities: true,
          UserImage: true,
          reportsReceived: { orderBy: { createdAt: "desc" }, take: 20 },
          verificationRequests: { orderBy: { createdAt: "desc" }, take: 5 },
        },
      });
      if (!user) return notFoundResponse(res, "User not found");
      return successResponse(res, user, "User fetched successfully");
    }

    if (id === req.userId) return getAuthProfile(req, res);

    if (await isBlockedBetween(req.userId, id)) return notFoundResponse(res, "User not found");
    const candidate = await prisma.user.findUnique({
      where: { id },
      include: { ...scoringUserInclude, privacySettings: true },
    });
    if (!candidate || candidate.status !== "ACTIVE") return notFoundResponse(res, "User not found");

    const [connected, tier, me] = await Promise.all([
      areConnected(req.userId, id),
      getUserTier(req.userId),
      prisma.user.findUnique({ where: { id: req.userId }, include: scoringUserInclude }),
    ]);

    const view = await buildMatchView({ meUser: me, candidate, tier, persistExplanation: false });
    return successResponse(
      res,
      {
        ...serializePublicProfile(candidate, { connected }),
        connected,
        compatibilityScore: view.score,
        compatibilityBreakdown: view.breakdown,
        lockedFeatures: view.locked,
        tier: view.tier,
      },
      "User fetched successfully"
    );
  } catch (err) {
    console.error("Error fetching user by ID:", err);
    return errorResponse(res, "Failed to fetch user");
  }
};

/**
 * Get current logged-in user's complete profile (protected)
 */
export const getAuthProfile = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      omit: { password: true },
      include: {
        profile: true,
        astrologicalProfile: true,
        preferences: true,
        subscription: { include: { plan: true } },
        socialActivities: true,
        hobbies: true,
        interests: true,
        privacySettings: true,
        Lifestyle: { include: { hobbies: true, interests: true, activities: true } },
        UserImage: true,
      },
    });
    if (!user) return notFoundResponse(res, "User not found");
    const tier = await getUserTier(req.userId);
    return successResponse(
      res,
      { ...user, age: calculateAge(user.profile?.dateOfBirth), tier: tier.key },
      "Full profile fetched successfully"
    );
  } catch (err) {
    console.error("Error fetching profile:", err);
    return errorResponse(res, "Failed to fetch profile");
  }
};

const PROFILE_TEXT = ["sexualOrientation", "ethnicity", "personalityType", "relationshipStatus", "educationLevel", "location", "country", "locationOfBirth"];
const num = (v) => (v === undefined || v === null || v === "" ? undefined : Number(v));

/**
 * Update profile (protected). Only whitelisted fields are accepted.
 */
export const updateProfile = async (req, res) => {
  try {
    const b = req.body || {};
    const errors = [];
    const profileData = {};
    const userData = {};

    if (b.fullName !== undefined) isNonEmptyString(b.fullName, 100) ? (profileData.fullName = b.fullName.trim()) : errors.push({ field: "fullName", message: "Invalid name" });
    if (b.gender !== undefined) isNonEmptyString(b.gender, 50) ? (profileData.gender = b.gender.trim()) : errors.push({ field: "gender", message: "Invalid gender" });
    if (b.bio !== undefined) (b.bio === null || (typeof b.bio === "string" && b.bio.length <= 1000)) ? (profileData.bio = b.bio) : errors.push({ field: "bio", message: "Bio must be 1000 characters or fewer" });
    if (b.profileImage !== undefined) profileData.profileImage = b.profileImage;
    if (b.images !== undefined) Array.isArray(b.images) && b.images.length <= 9 && b.images.every((u) => typeof u === "string") ? (profileData.images = b.images) : errors.push({ field: "images", message: "images must be an array of up to 9 URLs" });
    for (const k of PROFILE_TEXT) {
      if (b[k] === undefined) continue;
      if (b[k] === null || (typeof b[k] === "string" && b[k].length <= 200)) profileData[k] = b[k];
      else errors.push({ field: k, message: `${k} is too long` });
    }
    if (b.zodiacPreference !== undefined) {
      if (b.zodiacPreference === null || Object.values(ZodiacSign).includes(b.zodiacPreference)) profileData.zodiacPreference = b.zodiacPreference;
      else errors.push({ field: "zodiacPreference", message: "Invalid zodiac sign" });
    }
    for (const [lat, lon] of [["latitude", "longitude"], ["birthLatitude", "birthLongitude"]]) {
      if (b[lat] === undefined && b[lon] === undefined) continue;
      const la = num(b[lat]);
      const lo = num(b[lon]);
      if (Number.isFinite(la) && Number.isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180) {
        profileData[lat] = la;
        profileData[lon] = lo;
      } else errors.push({ field: lat, message: "Provide valid latitude and longitude together" });
    }

    let birthChanged = false;
    if (b.dateOfBirth !== undefined) {
      const dob = parseDob(b.dateOfBirth);
      if (!dob) errors.push({ field: "dateOfBirth", message: "Invalid date of birth" });
      else if (calculateAge(dob) < env.MIN_AGE) errors.push({ field: "dateOfBirth", message: `You must be at least ${env.MIN_AGE} years old` });
      else (profileData.dateOfBirth = dob), (birthChanged = true);
    }
    if (b.timeOfBirth !== undefined) {
      if (parseTime(b.timeOfBirth)) (profileData.timeOfBirth = b.timeOfBirth), (birthChanged = true);
      else errors.push({ field: "timeOfBirth", message: "Time of birth must look like HH:mm" });
    }
    if (b.locationOfBirth !== undefined || b.birthLatitude !== undefined) birthChanged = true;
    if (b.locationOfBirth !== undefined && b.birthLatitude === undefined) {
      // New place without coordinates → drop old ones so they are re-geocoded
      profileData.birthLatitude = null;
      profileData.birthLongitude = null;
    }

    if (b.question !== undefined) userData.question = b.question;

    const currentPhone = b.phoneNumber !== undefined
      ? (await prisma.userProfile.findUnique({ where: { userId: req.userId }, select: { phoneNumber: true } }))?.phoneNumber
      : null;
    if (b.phoneNumber !== undefined) {
      if (b.phoneNumber === null || b.phoneNumber === "") {
        profileData.phoneNumber = null;
      } else if (!isPhone(b.phoneNumber)) errors.push({ field: "phoneNumber", message: "Phone number must be in international format" });
      else {
        const normalized = normalizePhone(b.phoneNumber);
        const taken = await prisma.userProfile.findUnique({ where: { phoneNumber: normalized }, select: { userId: true } });
        if (taken && taken.userId !== req.userId) errors.push({ field: "phoneNumber", message: "This phone number is already registered to another account" });
        else if (normalized !== currentPhone) (profileData.phoneNumber = normalized);
      }
    }

    let emailChanged = false;
    if (b.email !== undefined) {
      const email = normalizeEmail(b.email);
      if (!isEmail(email)) errors.push({ field: "email", message: "A valid email is required" });
      else if (email !== req.user.email.toLowerCase()) {
        const clash = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" }, NOT: { id: req.userId } }, select: { id: true } });
        if (clash) errors.push({ field: "email", message: "Email already in use" });
        else (userData.email = email), (userData.isVerified = false), (emailChanged = true);
      }
    }
    if (errors.length) return validationErrorResponse(res, errors);

    const user = await prisma.user.update({
      where: { id: req.userId },
      data: { ...userData, ...(Object.keys(profileData).length && { profile: { update: profileData } }) },
      omit: { password: true },
      include: { profile: true, astrologicalProfile: true },
    });

    if (emailChanged) await sendOtp({ userId: user.id, purpose: OTP_PURPOSE.EMAIL_VERIFICATION, to: user.email });
    if (birthChanged) runPostProfileTasksInBackground(req.userId, { resetStale: true });

    return successResponse(
      res,
      { ...user, astroUpdated: false, astroRefreshing: birthChanged, requiresEmailVerification: emailChanged },
      "Profile updated successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update profile");
  }
};

/**
 * Change password (protected). Signs out every other device and returns a fresh session.
 */
export const changePassword = async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body || {};
    const errors = [];
    if (!oldPassword) errors.push({ field: "oldPassword", message: "Old password required" });
    const pwErr = passwordError(newPassword);
    if (pwErr) errors.push({ field: "newPassword", message: pwErr });
    if (errors.length) return validationErrorResponse(res, errors);

    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) return notFoundResponse(res, "User not found");
    if (!(await comparePassword(oldPassword, user.password))) return unauthorizedResponse(res, "Old password is incorrect");

    const updated = await prisma.$transaction(async (tx) => {
      await tx.userToken.deleteMany({ where: { userId: user.id } });
      return tx.user.update({
        where: { id: user.id },
        data: { password: await hashPassword(newPassword), tokenVersion: { increment: 1 } },
      });
    });
    const session = await issueUserSession(updated, req);
    return successResponse(res, session, "Password changed successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to change password");
  }
};

/**
 * Delete account (protected). Password-based accounts must confirm with their password.
 * Any active Stripe subscription is cancelled first.
 */
export const deleteAccount = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId }, include: { subscription: true } });
    if (!user) return notFoundResponse(res, "User not found");

    if (!user.firebaseUid) {
      const { password } = req.body || {};
      if (!password || !(await comparePassword(password, user.password)))
        return unauthorizedResponse(res, "Password confirmation is required to delete your account");
    }

    const stripe = getStripe();
    if (stripe && user.subscription?.stripeSubscriptionId) {
      try {
        await stripe.subscriptions.cancel(user.subscription.stripeSubscriptionId);
      } catch (e) {
        console.warn("[deleteAccount] could not cancel Stripe subscription:", e.message);
      }
    }
    await prisma.user.delete({ where: { id: req.userId } });
    return successResponse(res, null, "Account deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete account");
  }
};

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------
const isHttpsUrl = (u) => typeof u === "string" && u.length <= 1000 && /^https:\/\/[^\s]+$/i.test(u);

export const addUserImage = async (req, res) => {
  try {
    const { url, isPrimary = false, caption } = req.body || {};
    if (!isHttpsUrl(url)) return validationErrorResponse(res, [{ field: "url", message: "A valid https image URL is required" }]);
    if ((await prisma.userImage.count({ where: { userId: req.userId } })) >= 9)
      return errorResponse(res, "You can upload up to 9 photos", 400);

    const image = await prisma.$transaction(async (tx) => {
      if (isPrimary) await tx.userImage.updateMany({ where: { userId: req.userId }, data: { isPrimary: false } });
      const created = await tx.userImage.create({
        data: { userId: req.userId, url, isPrimary: Boolean(isPrimary), caption: caption ? String(caption).slice(0, 200) : null },
      });
      if (isPrimary) await tx.userProfile.update({ where: { userId: req.userId }, data: { profileImage: url } });
      return created;
    });
    return successResponse(res, image, "Photo added", 201);
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to add photo");
  }
};

export const deleteUserImage = async (req, res) => {
  try {
    const image = await prisma.userImage.findFirst({ where: { id: req.params.imageId, userId: req.userId } });
    if (!image) return notFoundResponse(res, "Photo not found");
    await prisma.userImage.delete({ where: { id: image.id } });
    return successResponse(res, null, "Photo removed");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to remove photo");
  }
};

// ---------------------------------------------------------------------------
// Push device tokens
// ---------------------------------------------------------------------------
export const registerDevice = async (req, res) => {
  try {
    const { token, platform } = req.body || {};
    if (!isNonEmptyString(token, 4096)) return validationErrorResponse(res, [{ field: "token", message: "Device token is required" }]);
    const p = String(platform || "").toLowerCase();
    if (!["ios", "android"].includes(p)) return validationErrorResponse(res, [{ field: "platform", message: "platform must be ios or android" }]);
    await prisma.deviceToken.upsert({
      where: { token },
      update: { userId: req.userId, platform: p },
      create: { token, platform: p, userId: req.userId },
    });
    return successResponse(res, null, "Device registered");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to register device");
  }
};

export const unregisterDevice = async (req, res) => {
  try {
    const { token } = req.body || {};
    if (!isNonEmptyString(token, 4096)) return validationErrorResponse(res, [{ field: "token", message: "Device token is required" }]);
    await prisma.deviceToken.deleteMany({ where: { token, userId: req.userId } });
    return successResponse(res, null, "Device removed");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to remove device");
  }
};

// ---------------------------------------------------------------------------
// Profile verification (selfie) — admins approve/reject in the moderation API
// ---------------------------------------------------------------------------
export const requestVerification = async (req, res) => {
  try {
    const { imageUrl } = req.body || {};
    if (!isHttpsUrl(imageUrl)) return validationErrorResponse(res, [{ field: "imageUrl", message: "A valid https image URL is required" }]);
    if (req.user.verificationStatus === "APPROVED") return errorResponse(res, "Your profile is already verified", 400);
    if (req.user.verificationStatus === "PENDING") return errorResponse(res, "A verification request is already pending", 400);

    const [request] = await prisma.$transaction([
      prisma.verificationRequest.create({ data: { userId: req.userId, imageUrl } }),
      prisma.user.update({ where: { id: req.userId }, data: { verificationStatus: "PENDING" } }),
    ]);
    return successResponse(res, request, "Verification request submitted", 201);
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to submit verification request");
  }
};

export const getMyVerification = async (req, res) => {
  try {
    const latest = await prisma.verificationRequest.findFirst({
      where: { userId: req.userId },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true, note: true, createdAt: true, reviewedAt: true },
    });
    return successResponse(res, { status: req.user.verificationStatus, latest }, "Verification status fetched");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch verification status");
  }
};
