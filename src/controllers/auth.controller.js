import { hashPassword, comparePassword, DUMMY_HASH } from "../utils/password.util.js";
import { LoveLanguage, RelationshipType, CompatibilityFocus } from "@prisma/client";
import admin from "../config/firebase.js";
import prisma from "../prisma/client.js";
import env from "../config/env.js";
import {
  errorResponse,
  forbiddenResponse,
  successResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import {
  issueUserSession,
  findRefreshSession,
  rotateRefreshSession,
  createUserAccessToken,
} from "../utils/token.util.js";
import { OTP_PURPOSE, sendOtp, verifyOtp as checkOtp } from "../services/otp.service.js";
import { runPostProfileTasksInBackground } from "../services/astro.service.js";
import { randomToken, sha256 } from "../utils/crypto.util.js";
import { calculateAge, parseDob } from "../utils/age.util.js";
import {
  isEmail,
  isPhone,
  normalizeEmail,
  normalizePhone,
  passwordError,
  isNonEmptyString,
} from "../utils/validators.util.js";
import { parseTime } from "../utils/astrologyCalculator.util.js";
import { logEvent, EVENT } from "../utils/events.util.js";

const GENERIC_CODE_ERROR = "Invalid or expired code";

const findUserByEmail = (email, args = {}) =>
  prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, ...args });

/** email or phone → user (with profile). */
const findUserByIdentifier = async (identifier, args = {}) => {
  const id = String(identifier || "").trim();
  if (id.includes("@")) return findUserByEmail(normalizeEmail(id), args);
  return prisma.user.findFirst({ where: { profile: { phoneNumber: normalizePhone(id) } }, ...args });
};

const num = (v) => (v === undefined || v === null || v === "" ? undefined : Number(v));
const validCoord = (lat, lon) =>
  lat === undefined ||
  lon === undefined ||
  (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180);

const asIdList = (v) =>
  Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === "string" && x.length <= 64))].slice(0, 100) : [];

/** Only ids that exist — silently drops unknown ones instead of failing the whole request. */
const validIds = async (tx, model, ids) =>
  ids.length ? (await tx[model].findMany({ where: { id: { in: ids } }, select: { id: true } })).map((r) => ({ id: r.id })) : [];

/** Shared validation for the birth + profile fields used by register and onboarding. */
const validateProfileFields = (b, { requireBirth }) => {
  const errors = [];
  const req = (cond, field, message) => !cond && errors.push({ field, message });

  if (requireBirth || b.fullName !== undefined) req(isNonEmptyString(b.fullName, 100), "fullName", "Full name is required");
  if (requireBirth || b.gender !== undefined) req(isNonEmptyString(b.gender, 50), "gender", "Gender is required");

  let dob;
  if (requireBirth || b.dateOfBirth !== undefined) {
    dob = parseDob(b.dateOfBirth);
    if (!dob) errors.push({ field: "dateOfBirth", message: "A valid date of birth is required" });
    else if (calculateAge(dob) < env.MIN_AGE)
      errors.push({ field: "dateOfBirth", message: `You must be at least ${env.MIN_AGE} years old` });
  }
  if (requireBirth || b.locationOfBirth !== undefined)
    req(isNonEmptyString(b.locationOfBirth, 200), "locationOfBirth", "Location of birth is required");
  if (requireBirth || b.timeOfBirth !== undefined)
    req(parseTime(b.timeOfBirth), "timeOfBirth", "Time of birth must look like HH:mm");
  if (b.bio !== undefined && b.bio !== null) req(typeof b.bio === "string" && b.bio.length <= 1000, "bio", "Bio must be 1000 characters or fewer");
  if (b.phoneNumber) req(isPhone(b.phoneNumber), "phoneNumber", "Phone number must be in international format, e.g. +15551234567");

  const coords = {
    birthLatitude: num(b.birthLatitude),
    birthLongitude: num(b.birthLongitude),
    latitude: num(b.latitude),
    longitude: num(b.longitude),
  };
  req(validCoord(coords.birthLatitude, coords.birthLongitude), "birthLatitude", "Invalid birth coordinates");
  req(validCoord(coords.latitude, coords.longitude), "latitude", "Invalid coordinates");
  return { errors, dob, coords };
};

const profileData = (b, dob, coords) => ({
  ...(b.fullName !== undefined && { fullName: b.fullName.trim() }),
  ...(b.gender !== undefined && { gender: b.gender.trim() }),
  ...(dob && { dateOfBirth: dob }),
  ...(b.timeOfBirth !== undefined && { timeOfBirth: b.timeOfBirth }),
  ...(b.locationOfBirth !== undefined && { locationOfBirth: b.locationOfBirth.trim() }),
  ...(b.bio !== undefined && { bio: b.bio }),
  ...(b.profileImage !== undefined && { profileImage: b.profileImage }),
  ...(b.country !== undefined && { country: b.country }),
  ...(b.phoneNumber && { phoneNumber: normalizePhone(b.phoneNumber) }),
  ...Object.fromEntries(Object.entries(coords).filter(([, v]) => v !== undefined)),
});

/** Public shape of the logged-in user (never includes the password hash). */
const safeUser = (id) =>
  prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      isVerified: true,
      isOnboarded: true,
      profile: true,
      astrologicalProfile: true,
    },
  });

/**
 * Register user
 */
export const register = async (req, res) => {
  try {
    const b = req.body || {};
    const email = normalizeEmail(b.email);
    const errors = [];
    if (!isEmail(email)) errors.push({ field: "email", message: "A valid email is required" });
    const pwErr = passwordError(b.password);
    if (pwErr) errors.push({ field: "password", message: pwErr });
    const { errors: profileErrors, dob, coords } = validateProfileFields(b, { requireBirth: true });
    errors.push(...profileErrors);
    if (errors.length) return validationErrorResponse(res, errors);

    if (await findUserByEmail(email, { select: { id: true } }))
      return errorResponse(res, "User already exists with this email", 400);
    const phone = b.phoneNumber ? normalizePhone(b.phoneNumber) : null;
    if (phone && (await prisma.userProfile.findUnique({ where: { phoneNumber: phone }, select: { id: true } })))
      return errorResponse(res, "This phone number is already registered to another account", 400);

    const hashedPassword = await hashPassword(b.password);

    const user = await prisma.$transaction(async (tx) => {
      const hobbies = await validIds(tx, "hobby", asIdList(b.hobbies));
      const interests = await validIds(tx, "interest", asIdList(b.interests));
      const socialActivities = await validIds(tx, "socialActivity", asIdList(b.socialActivities));

      return tx.user.create({
        data: {
          email,
          password: hashedPassword,
          isVerified: false,
          isOnboarded: true,
          profile: { create: profileData({ ...b, phoneNumber: phone }, dob, coords) },
          privacySettings: {
            create: {
              profilePublic: b.isPrivate === undefined ? true : !b.isPrivate,
              showLocation: b.showLocation ?? true,
            },
          },
          astrologicalProfile: { create: {} },
          hobbies: { connect: hobbies },
          interests: { connect: interests },
          socialActivities: { connect: socialActivities },
        },
      });
    });

    await sendOtp({ userId: user.id, purpose: OTP_PURPOSE.EMAIL_VERIFICATION, to: email });
    const { accessToken, refreshToken } = await issueUserSession(user, req);

    // Chart, AI narrative, horoscopes and the first daily matches are built in the background
    runPostProfileTasksInBackground(user.id);

    return successResponse(
      res,
      {
        id: user.id,
        email: user.email,
        accessToken,
        refreshToken,
        requiresVerification: true,
        timeOfBirth: b.timeOfBirth,
        locationOfBirth: b.locationOfBirth,
      },
      "User registered successfully. Please verify your email.",
      201
    );
  } catch (error) {
    console.error("Registration error:", error);
    return errorResponse(res, "Registration failed");
  }
};

/**
 * Login (email or phone + password)
 */
export const login = async (req, res) => {
  try {
    const { identifier, password } = req.body || {};
    const errors = [];
    if (!isNonEmptyString(identifier, 254))
      errors.push({ field: "identifier", message: "Email or phone is required" });
    if (!isNonEmptyString(password, 128)) errors.push({ field: "password", message: "Password is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const user = await findUserByIdentifier(identifier);
    const valid = await comparePassword(password, user?.password || DUMMY_HASH);
    if (!user || !valid) return unauthorizedResponse(res, "Invalid credentials");

    if (user.status !== "ACTIVE") return forbiddenResponse(res, "This account has been suspended");

    if (!user.isVerified) {
      return res.status(403).json({
        success: false,
        message: "Please verify your email before logging in",
        data: { requiresVerification: true, channel: "email" },
      });
    }

    const { accessToken, refreshToken } = await issueUserSession(user, req);
    await prisma.user.update({ where: { id: user.id }, data: { lastActiveAt: new Date() } });
    logEvent(user.id, EVENT.LOGIN);

    return successResponse(
      res,
      {
        user: await safeUser(user.id),
        accessToken,
        refreshToken,
        matches: [], // fetched on demand from GET /match (daily pulls)
      },
      "Login successful"
    );
  } catch (err) {
    console.error("Login error:", err);
    return errorResponse(res, "Failed to login");
  }
};

/**
 * Refresh token (rotates the refresh token for this device)
 */
export const refreshToken = async (req, res) => {
  try {
    const { refreshToken: raw } = req.body || {};
    if (typeof raw !== "string" || !raw)
      return validationErrorResponse(res, [{ field: "refreshToken", message: "Refresh token required" }]);

    const stored = await findRefreshSession(raw);
    if (!stored || !stored.isValid || stored.type !== "REFRESH")
      return unauthorizedResponse(res, "Invalid refresh token");
    if (stored.expiresAt < new Date()) {
      await prisma.userToken.delete({ where: { id: stored.id } }).catch(() => {});
      return unauthorizedResponse(res, "Refresh token expired");
    }
    const user = await prisma.user.findUnique({ where: { id: stored.userId }, omit: { password: true } });
    if (!user || user.status !== "ACTIVE") return unauthorizedResponse(res, "Invalid refresh token");

    const newRefresh = await rotateRefreshSession(stored.id);
    return successResponse(
      res,
      { accessToken: createUserAccessToken(user), refreshToken: newRefresh },
      "Token refreshed successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to refresh token");
  }
};

/**
 * Logout (invalidates this device's refresh token). Always succeeds — idempotent.
 */
export const logout = async (req, res) => {
  try {
    const { refreshToken: raw } = req.body || {};
    if (typeof raw !== "string" || !raw)
      return validationErrorResponse(res, [{ field: "refreshToken", message: "Refresh token required" }]);
    await prisma.userToken.deleteMany({ where: { token: sha256(raw) } });
    return successResponse(res, null, "Logged out successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to logout");
  }
};

/**
 * Logout from every device (also kills outstanding access tokens)
 */
export const logoutAll = async (req, res) => {
  try {
    await prisma.$transaction([
      prisma.userToken.deleteMany({ where: { userId: req.userId } }),
      prisma.user.update({ where: { id: req.userId }, data: { tokenVersion: { increment: 1 } } }),
    ]);
    return successResponse(res, null, "Logged out from all devices");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to logout");
  }
};

/**
 * Request password reset by email. Always answers the same way (no account enumeration).
 */
export const requestPasswordReset = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email || req.body?.identifier);
    if (!isEmail(email))
      return validationErrorResponse(res, [{ field: "email", message: "A valid email is required" }]);

    const user = await findUserByEmail(email);
    if (user && user.status === "ACTIVE") {
      await sendOtp({ userId: user.id, purpose: OTP_PURPOSE.PASSWORD_RESET, to: user.email });
    }
    return successResponse(res, null, "If an account exists, a reset code has been sent");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to request password reset");
  }
};

/**
 * Reset password using the emailed code
 */
export const resetPassword = async (req, res) => {
  try {
    const { code, newPassword } = req.body || {};
    const email = normalizeEmail(req.body?.email || req.body?.identifier);
    const errors = [];
    if (!isEmail(email)) errors.push({ field: "email", message: "A valid email is required" });
    if (!code) errors.push({ field: "code", message: "Code required" });
    const pwErr = passwordError(newPassword);
    if (pwErr) errors.push({ field: "newPassword", message: pwErr });
    if (errors.length) return validationErrorResponse(res, errors);

    const user = await findUserByEmail(email);
    const check = user ? await checkOtp(user.id, OTP_PURPOSE.PASSWORD_RESET, code) : { ok: false };
    if (!check.ok) return unauthorizedResponse(res, GENERIC_CODE_ERROR);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        // a successful reset proves control of the mailbox
        data: { password: await hashPassword(newPassword), tokenVersion: { increment: 1 }, isVerified: true },
      }),
      prisma.userToken.deleteMany({ where: { userId: user.id } }),
    ]);
    return successResponse(res, null, "Password reset successful");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to reset password");
  }
};

/**
 * Verify email using code
 */
export const verifyAccount = async (req, res) => {
  try {
    const { email, code } = req.body || {};
    const errors = [];
    if (!isEmail(email)) errors.push({ field: "email", message: "Email required" });
    if (!code) errors.push({ field: "code", message: "Code required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const user = await findUserByEmail(normalizeEmail(email), { select: { id: true } });
    const check = user ? await checkOtp(user.id, OTP_PURPOSE.EMAIL_VERIFICATION, code) : { ok: false };
    if (!check.ok) return unauthorizedResponse(res, GENERIC_CODE_ERROR);

    await prisma.user.update({ where: { id: user.id }, data: { isVerified: true } });
    return successResponse(res, null, "Account verified successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to verify account");
  }
};

/**
 * Resend email verification (same answer whether or not the account exists)
 */
export const resendVerification = async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!isEmail(email)) return validationErrorResponse(res, [{ field: "email", message: "Email required" }]);

    const user = await findUserByEmail(normalizeEmail(email));
    if (user && !user.isVerified && user.status === "ACTIVE") {
      await sendOtp({ userId: user.id, purpose: OTP_PURPOSE.EMAIL_VERIFICATION, to: user.email });
    }
    return successResponse(res, null, "If the account needs verification, a code has been sent");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to resend verification");
  }
};

/**
 * Social Login (Firebase)
 */
export const socialLogin = async (req, res) => {
  try {
    const { idToken } = req.body || {};
    if (typeof idToken !== "string" || !idToken)
      return validationErrorResponse(res, [{ field: "idToken", message: "Firebase ID token is required" }]);

    let decoded;
    try {
      decoded = await admin.auth().verifyIdToken(idToken);
    } catch (error) {
      console.warn("Firebase token verification failed:", error.code || error.message);
      return unauthorizedResponse(res, "Invalid Firebase token");
    }

    const { name, picture, uid, firebase } = decoded;
    const email = normalizeEmail(decoded.email);
    if (!email) return errorResponse(res, "Email not provided by social provider", 400);
    // Linking to an existing account by email is only safe if the provider verified that email
    if (decoded.email_verified !== true)
      return errorResponse(res, "Your social account's email is not verified", 400);

    const signInProvider = firebase?.sign_in_provider;
    const provider = signInProvider === "apple.com" ? "APPLE" : signInProvider === "phone" ? "PHONE" : signInProvider === "password" ? "EMAIL" : "GOOGLE";

    let user = await prisma.user.findFirst({
      where: { OR: [{ firebaseUid: uid }, { email: { equals: email, mode: "insensitive" } }] },
    });

    if (user && user.status !== "ACTIVE") return forbiddenResponse(res, "This account has been suspended");

    if (!user) {
      user = await prisma.user.create({
        data: {
          email,
          firebaseUid: uid,
          provider,
          password: await hashPassword(randomToken(24)), // unusable random password
          isVerified: true,
          isOnboarded: false,
          profile: {
            create: {
              fullName: name || "Soul Ties Member",
              profileImage: picture,
              dateOfBirth: new Date("2000-01-01"), // placeholder — replaced in onboarding (required there)
              gender: "Not Specified",
            },
          },
          privacySettings: { create: {} },
          astrologicalProfile: { create: {} },
        },
      });
    } else if (!user.firebaseUid) {
      user = await prisma.user.update({ where: { id: user.id }, data: { firebaseUid: uid, provider, isVerified: true } });
    }

    const { accessToken, refreshToken } = await issueUserSession(user, req);
    await prisma.user.update({ where: { id: user.id }, data: { lastActiveAt: new Date() } });
    return successResponse(
      res,
      { user: await safeUser(user.id), accessToken, refreshToken },
      "Social login successful"
    );
  } catch (error) {
    console.error("Social login error:", error);
    return errorResponse(res, "Failed to perform social login");
  }
};

/**
 * Complete onboarding (bulk update)
 */
export const completeOnboarding = async (req, res) => {
  try {
    const userId = req.userId;
    const b = req.body || {};
    const firstTime = !req.user.isOnboarded;

    const { errors, dob, coords } = validateProfileFields(b, { requireBirth: firstTime });
    const bad = (v, allowed) => v !== undefined && v !== null && !allowed.includes(v);
    const loveLanguages = b.loveLanguages;
    if (loveLanguages !== undefined && (!Array.isArray(loveLanguages) || loveLanguages.some((l) => bad(l, Object.values(LoveLanguage)))))
      errors.push({ field: "loveLanguages", message: `Must be an array of: ${Object.values(LoveLanguage).join(", ")}` });
    if (bad(b.relationshipType, Object.values(RelationshipType)))
      errors.push({ field: "relationshipType", message: `Must be one of: ${Object.values(RelationshipType).join(", ")}` });
    if (bad(b.compatibilityFocus, Object.values(CompatibilityFocus)))
      errors.push({ field: "compatibilityFocus", message: `Must be one of: ${Object.values(CompatibilityFocus).join(", ")}` });
    if (errors.length) return validationErrorResponse(res, errors);

    if (b.phoneNumber) {
      const phone = normalizePhone(b.phoneNumber);
      const taken = await prisma.userProfile.findUnique({ where: { phoneNumber: phone }, select: { userId: true } });
      if (taken && taken.userId !== userId)
        return errorResponse(res, "This phone number is already registered to another account", 400);
    }

    const prefData = {
      soulmateBelief: b.soulmateBelief,
      loveLanguages,
      relationshipType: b.relationshipType,
      sharedSpirituality: b.sharedSpirituality,
      independenceInLove: b.independenceInLove,
      compatibilityFocus: b.compatibilityFocus,
      minAge: Number.isInteger(b.minAge) ? Math.max(b.minAge, env.MIN_AGE) : undefined,
      maxAge: Number.isInteger(b.maxAge) ? Math.min(b.maxAge, 120) : undefined,
      maxDistance: Number.isInteger(b.maxDistance) ? b.maxDistance : undefined,
      interestedIn: Array.isArray(b.interestedIn) ? b.interestedIn.filter((g) => typeof g === "string").slice(0, 10) : undefined,
    };

    await prisma.$transaction(async (tx) => {
      await tx.userProfile.update({
        where: { userId },
        data: profileData({ ...b, phoneNumber: b.phoneNumber ? normalizePhone(b.phoneNumber) : undefined }, dob, coords),
      });

      const rel = {};
      if (b.hobbies) rel.hobbies = { set: await validIds(tx, "hobby", asIdList(b.hobbies)) };
      if (b.interests) rel.interests = { set: await validIds(tx, "interest", asIdList(b.interests)) };
      if (b.socialActivities) rel.socialActivities = { set: await validIds(tx, "socialActivity", asIdList(b.socialActivities)) };
      await tx.user.update({ where: { id: userId }, data: { ...rel, isOnboarded: true } });

      await tx.preferences.upsert({
        where: { userId },
        create: { userId, ...prefData },
        update: prefData,
      });
    });

    runPostProfileTasksInBackground(userId, { resetStale: Boolean(dob || b.timeOfBirth || b.locationOfBirth) && !firstTime });
    return successResponse(res, null, "Onboarding completed successfully");
  } catch (error) {
    console.error("Onboarding error:", error);
    return errorResponse(res, "Failed to complete onboarding");
  }
};

/**
 * Check if email is unique
 */
export const checkEmailUnique = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!isEmail(email)) return validationErrorResponse(res, [{ field: "email", message: "A valid email is required" }]);
    const existing = await findUserByEmail(email, { select: { id: true } });
    return successResponse(
      res,
      { isUnique: !existing },
      existing ? "Email is already registered" : "Email is unique"
    );
  } catch (err) {
    console.error("Check email error:", err);
    return errorResponse(res, "Failed to check email uniqueness");
  }
};

/**
 * Check if phone number is unique
 */
export const checkPhoneUnique = async (req, res) => {
  try {
    const { phoneNumber } = req.body || {};
    if (!isPhone(phoneNumber))
      return validationErrorResponse(res, [{ field: "phoneNumber", message: "A valid phone number is required" }]);
    const existing = await prisma.userProfile.findUnique({
      where: { phoneNumber: normalizePhone(phoneNumber) },
      select: { id: true },
    });
    return successResponse(
      res,
      { isUnique: !existing },
      existing ? "Phone number is already registered" : "Phone number is unique"
    );
  } catch (err) {
    console.error("Check phone error:", err);
    return errorResponse(res, "Failed to check phone number uniqueness");
  }
};
