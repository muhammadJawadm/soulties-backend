import bcrypt from "bcryptjs";
import admin from "../config/firebase.js";
import prisma from "../prisma/client.js";
import {
  sendVerificationEmail,
  sendPasswordResetEmail,
} from "../utils/mailer.util.js";
import {
  generateMatchesForUser,
  generateEnergySignature,
} from "../utils/matchService.utils.js";
import { generateAstroProfile } from "../utils/openai.util.js";
import { mapToZodiac } from "../utils/astrology.util.js";
import { generateInitialHoroscopesForUser } from "../jobs/astrology.cron.js";
import {
  errorResponse,
  forbiddenResponse,
  notFoundResponse,
  successResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import { authenticate } from "../middlewares/auth.middlewares.js";
import {
  createAccessToken,
  createRefreshTokenString,
  upsertRefreshToken,
} from "../utils/token.util.js";

const REFRESH_TOKEN_EXPIRES_DAYS = parseInt(
  process.env.REFRESH_TOKEN_EXPIRES_DAYS,
  10,
);

/**
 * Register user
 */
export const register = async (req, res) => {
  try {
    const {
      email,
      password,
      fullName,
      phoneNumber,
      gender,
      dateOfBirth,
      profileImage,
      locationOfBirth,
      country,
      timeOfBirth,
      bio,
      hobbies = [],
      interests = [],
      socialActivities = [],
      isPrivate,
      showLocation,
    } = req.body;

    // ---- VALIDATION ----
    const errors = [];
    if (!email) errors.push({ field: "email", message: "Email is required" });
    if (!password)
      errors.push({ field: "password", message: "Password is required" });
    if (!fullName)
      errors.push({ field: "fullName", message: "Full name is required" });
    if (!gender)
      errors.push({ field: "gender", message: "Gender is required" });
    if (!dateOfBirth)
      errors.push({
        field: "dateOfBirth",
        message: "Date of birth is required",
      });
    if (!locationOfBirth)
      errors.push({
        field: "locationOfBirth",
        message: "Location of birth is required",
      });
    if (!timeOfBirth)
      errors.push({
        field: "timeOfBirth",
        message: "Time of birth is required",
      });
    if (errors.length) return validationErrorResponse(res, errors);

    // ---- CHECK IF USER EXISTS ----
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing)
      return errorResponse(res, "User already exists with this email", 400);

    // ---- CHECK IF PHONE NUMBER ALREADY IN USE ----
    if (phoneNumber) {
      const existingPhone = await prisma.userProfile.findUnique({
        where: { phoneNumber },
      });
      if (existingPhone)
        return errorResponse(
          res,
          "This phone number is already registered to another account",
          400,
        );
    }

    // ---- HASH PASSWORD ----
    const hashedPassword = await bcrypt.hash(password, 10);

    // ---- CREATE USER & RELATED DATA ----
    const { newUser, userProfile } = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          email,
          password: hashedPassword,
          isVerified: false,
          isOnboarded: true,
        },
      });

      const userProfile = await tx.userProfile.create({
        data: {
          userId: newUser.id,
          fullName,
          phoneNumber,
          country,
          gender,
          dateOfBirth: new Date(dateOfBirth),
          locationOfBirth,
          timeOfBirth,
          profileImage,
          bio,
          country,
        },
      });

      await tx.privacySettings.create({
        data: {
          userId: newUser.id,
          profilePublic: isPrivate ?? false,
          showLocation: showLocation ?? true,
        },
      });

      // Connect hobbies
      if (hobbies.length) {
        const validHobbies = await tx.hobby.findMany({
          where: { id: { in: hobbies } },
        });
        if (validHobbies.length) {
          await tx.user.update({
            where: { id: newUser.id },
            data: {
              hobbies: { connect: validHobbies.map((h) => ({ id: h.id })) },
            },
          });
        }
      }

      // Connect interests
      if (interests.length) {
        await tx.user.update({
          where: { id: newUser.id },
          data: { interests: { connect: interests.map((i) => ({ id: i })) } },
        });
      }

      // Connect social activities
      if (socialActivities.length) {
        await tx.user.update({
          where: { id: newUser.id },
          data: {
            socialActivities: {
              connect: socialActivities.map((a) => ({ id: a })),
            },
          },
        });
      }

      // Create empty astrological profile
      await tx.astrologicalProfile.create({ data: { userId: newUser.id } });

      return { newUser, userProfile };
    });

    if (Array.isArray(hobbies) && hobbies.length > 0) {
      // Get only valid hobbies that exist in DB
      const validHobbies = await prisma.hobby.findMany({
        where: { id: { in: hobbies } },
        select: { id: true },
      });

      if (validHobbies.length > 0) {
        await prisma.user.update({
          where: { id: newUser.id },
          data: {
            hobbies: {
              connect: validHobbies.map((h) => ({ id: h.id })),
            },
          },
        });
      } else {
        console.warn("⚠️ No valid hobbies found for IDs:", hobbies);
      }
    } else {
      console.log("ℹ️ No hobbies provided, skipping hobby connection.");
    }

    // --- CONNECT INTERESTS ---
    if (Array.isArray(interests) && interests.length > 0) {
      const validInterests = await prisma.interest.findMany({
        where: { id: { in: interests } },
      });

      if (validInterests.length > 0) {
        await prisma.user.update({
          where: { id: newUser.id },
          data: {
            interests: {
              connect: validInterests.map((i) => ({ id: i.id })),
            },
          },
        });
      } else {
        console.warn("No valid interests found for IDs:", interests);
      }
    }

    if (Array.isArray(socialActivities) && socialActivities.length) {
      const validActivities = await prisma.socialActivity.findMany({
        where: { id: { in: socialActivities } },
      });
      if (validActivities.length) {
        await prisma.user.update({
          where: { id: newUser.id },
          data: {
            socialActivities: {
              connect: validActivities.map((a) => ({ id: a.id })),
            },
          },
        });
      }
    }

    // ---- GENERATE ASTRO PROFILE ----
    try {
      // Format dateOfBirth as YYYY-MM-DD so OpenAI receives a consistent date string
      const profileForAstro = {
        ...userProfile,
        dateOfBirth: userProfile.dateOfBirth
          ? new Date(userProfile.dateOfBirth).toISOString().split("T")[0]
          : null,
      };

      const astroData = await generateAstroProfile(profileForAstro);

      if (astroData) {
        await prisma.astrologicalProfile.update({
          where: { userId: newUser.id },
          data: astroData,
        });

        const signature = generateEnergySignature({
          sunSign: astroData.sunSign,
          moonSign: astroData.moonSign,
        });

        await prisma.userProfile.update({
          where: { userId: newUser.id },
          data: { energySignature: signature },
        });
      }

      // Attempt immediate generation of Daily, Weekly, Monthly horoscopes
      generateInitialHoroscopesForUser(newUser.id).catch((err) => {
        console.error(
          "Failed to generate initial horoscopes in background:",
          err,
        );
      });
    } catch (err) {
      console.error("Astro profile generation failed:", err);
    }

    // ---- GENERATE MATCHES IMMEDIATELY ----
    try {
      await generateMatchesForUser(newUser.id);
    } catch (err) {
      console.error("Initial match generation failed:", err);
    }

    // ---- GENERATE OTP ----
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60);

    await prisma.otpVerification.create({
      data: {
        userId: newUser.id,
        code,
        purpose: "EMAIL_VERIFICATION",
        expiresAt,
        isUsed: false,
      },
    });

    await sendVerificationEmail(email, code);
    const accessToken = createAccessToken({ userId: newUser.id });
    const refreshTokenString = createRefreshTokenString();

    const refreshExpiresAt = new Date(
      Date.now() + REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
    );

    await upsertRefreshToken(newUser.id, refreshTokenString, refreshExpiresAt);

    return successResponse(
      res,
      {
        id: newUser.id,
        email: newUser.email,
        accessToken,
        refreshToken: refreshTokenString,
        timeOfBirth,
        locationOfBirth,
      },
      "User registered successfully. Please verify your email.",
    );
  } catch (error) {
    console.error(error);
    return errorResponse(res, "Registration failed");
  }
};

/**
 * Login (email/password) + astrological matching
 */
export const login = async (req, res) => {
  try {
    const { identifier, password } = req.body || {};
    const errors = [];

    if (!identifier)
      errors.push({
        field: "identifier",
        message: "Email or phone is required",
      });

    if (!password)
      errors.push({
        field: "password",
        message: "Password is required",
      });

    if (errors.length) return validationErrorResponse(res, errors);

    // check if identifier is email or phone
    const isEmail = identifier.includes("@");

    // find user by email OR phone
    const user = await prisma.user.findFirst({
      where: isEmail
        ? { email: identifier }
        : { profile: { phoneNumber: identifier } },
      include: {
        astrologicalProfile: true,
        UserToken: true,
        profile: true,
      },
    });

    if (!user) return unauthorizedResponse(res, "User not found");

    // verify password
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return unauthorizedResponse(res, "Invalid credentials");

    // email verification check ONLY for email login
    if (
      isEmail &&
      user.UserToken?.type === "VERIFICATION" &&
      !user.isVerified
    ) {
      return forbiddenResponse(
        res,
        "Please verify your email before logging in",
      );
    }

    // create tokens
    const accessToken = createAccessToken({ userId: user.id });
    const refreshTokenString = createRefreshTokenString();
    const refreshExpiresAt = new Date(
      Date.now() + REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
    );

    await upsertRefreshToken(user.id, refreshTokenString, refreshExpiresAt);

    // fetch safe user data
    const safeUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        email: true,
        profile: true,
        astrologicalProfile: true,
      },
    });

    // generate matches
    let matches = [];
    if (user.astrologicalProfile) {
      matches = await generateMatchesForUser(user.id);
    }

    return successResponse(
      res,
      {
        user: safeUser,
        accessToken,
        refreshToken: refreshTokenString,
        matches,
      },
      "Login successful",
    );
  } catch (err) {
    console.error("Login error:", err);
    return errorResponse(res, "Failed to login");
  }
};

/**
 * Refresh token
 */
export const refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.body || {};
    if (!refreshToken)
      return validationErrorResponse(res, [
        { field: "refreshToken", message: "Refresh token required" },
      ]);

    const stored = await prisma.userToken.findUnique({
      where: { token: refreshToken },
    });
    if (!stored || !stored.isValid)
      return unauthorizedResponse(res, "Invalid refresh token");
    if (stored.expiresAt < new Date()) {
      // mark invalid
      await prisma.userToken.update({
        where: { id: stored.id },
        data: { isValid: false },
      });
      return unauthorizedResponse(res, "Refresh token expired");
    }

    // issue new access token
    const accessToken = createAccessToken({ userId: stored.userId });
    // Optionally rotate refresh token:
    const newRefresh = createRefreshTokenString();
    const newExpiresAt = new Date(
      Date.now() + REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
    );
    await upsertRefreshToken(stored.userId, newRefresh, newExpiresAt);

    return successResponse(
      res,
      { accessToken, refreshToken: newRefresh },
      "Token refreshed successfully",
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to refresh token");
  }
};

/**
 * Logout (invalidate refresh token)
 */
export const logout = async (req, res) => {
  try {
    const { refreshToken } = req.body || {};
    if (!refreshToken)
      return validationErrorResponse(res, [
        { field: "refreshToken", message: "Refresh token required" },
      ]);

    const stored = await prisma.userToken.findUnique({
      where: { token: refreshToken },
    });
    if (!stored) return notFoundResponse(res, "Token not found");

    await prisma.userToken.update({
      where: { id: stored.id },
      data: { isValid: false },
    });

    return successResponse(res, null, "Logged out successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to logout");
  }
};

/**
 * Request password reset (generate token in UserToken OR OtpVerification)
 */
export const requestPasswordReset = async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email)
      return validationErrorResponse(res, [
        { field: "email", message: "Email required" },
      ]);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return notFoundResponse(res, "User not found");

    const code = Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit code
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60); // 1 hour

    // upsert OtpVerification for password reset (userId unique)
    await prisma.otpVerification.upsert({
      where: { userId: user.id },
      update: { code, purpose: "PASSWORD_RESET", expiresAt, isUsed: false },
      create: {
        code,
        purpose: "PASSWORD_RESET",
        expiresAt,
        isUsed: false,
        userId: user.id,
      },
    });

    await sendPasswordResetEmail(email, code);

    return successResponse(res, null, "Password reset code sent");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to request password reset");
  }
};

/**
 * Reset password using code
 */
export const resetPassword = async (req, res) => {
  try {
    const { email, code, newPassword } = req.body || {};
    const errors = [];
    if (!email) errors.push({ field: "email", message: "Email required" });
    if (!code) errors.push({ field: "code", message: "Code required" });
    if (!newPassword)
      errors.push({ field: "newPassword", message: "New password required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return notFoundResponse(res, "User not found");

    const otp = await prisma.otpVerification.findUnique({
      where: { userId: user.id },
    });
    if (!otp || otp.isUsed || otp.code !== code || otp.expiresAt < new Date()) {
      return unauthorizedResponse(res, "Invalid or expired code");
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { password: hashed },
    });
    await prisma.otpVerification.update({
      where: { id: otp.id },
      data: { isUsed: true },
    });

    // Invalidate existing refresh token(s)
    await prisma.userToken.updateMany({
      where: { userId: user.id },
      data: { isValid: false },
    });

    return successResponse(res, null, "Password reset successful");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to reset password");
  }
};

/**
 * Verify account using code
 */
export const verifyAccount = async (req, res) => {
  try {
    const { email, code } = req.body || {};
    const errors = [];
    if (!email) errors.push({ field: "email", message: "Email required" });
    if (!code) errors.push({ field: "code", message: "Code required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return notFoundResponse(res, "User not found");

    const otp = await prisma.otpVerification.findUnique({
      where: { userId: user.id },
    });
    if (!otp || otp.isUsed || otp.code !== code || otp.expiresAt < new Date()) {
      return unauthorizedResponse(res, "Invalid or expired code");
    }

    // Mark user as verified
    await prisma.user.update({
      where: { id: user.id },
      data: { isVerified: true },
    });

    await prisma.otpVerification.update({
      where: { id: otp.id },
      data: { isUsed: true },
    });

    return successResponse(res, null, "Account verified successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to verify account");
  }
};

/**
 * Resend verification
 */
export const resendVerification = async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email)
      return validationErrorResponse(res, [
        { field: "email", message: "Email required" },
      ]);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return notFoundResponse(res, "User not found");

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24); // 24 hours

    await prisma.otpVerification.upsert({
      where: { userId: user.id },
      update: { code, purpose: "EMAIL_VERIFICATION", expiresAt, isUsed: false },
      create: {
        code,
        purpose: "EMAIL_VERIFICATION",
        expiresAt,
        isUsed: false,
        userId: user.id,
      },
    });

    await sendVerificationEmail(email, code);

    return successResponse(res, null, "Verification code resent");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to resend verification");
  }
};

/**
 * Verify OTP (generic - for phone or other purposes)
 */
export const verifyOtp = async (req, res) => {
  try {
    const { userId, code, purpose } = req.body || {};
    const errors = [];
    if (!userId) errors.push({ field: "userId", message: "userId required" });
    if (!code) errors.push({ field: "code", message: "code required" });
    if (!purpose)
      errors.push({ field: "purpose", message: "purpose required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const otp = await prisma.otpVerification.findUnique({ where: { userId } });
    if (
      !otp ||
      otp.isUsed ||
      otp.code !== code ||
      otp.purpose !== purpose ||
      otp.expiresAt < new Date()
    ) {
      return unauthorizedResponse(res, "Invalid or expired OTP");
    }

    await prisma.otpVerification.update({
      where: { id: otp.id },
      data: { isUsed: true },
    });

    return successResponse(res, null, "OTP verified");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to verify OTP");
  }
};

/**
 * Social Login (Firebase)
 */
export const socialLogin = async (req, res) => {
  try {
    const { idToken } = req.body;

    if (!idToken) {
      return validationErrorResponse(res, [
        { field: "idToken", message: "Firebase ID token is required" },
      ]);
    }

    // Verify Firebase token
    let decodedToken;
    try {
      decodedToken = await admin.auth().verifyIdToken(idToken);
    } catch (error) {
      console.error("Firebase token verification failed:", error);
      return unauthorizedResponse(res, "Invalid Firebase token");
    }

    const { email, name, picture, uid, firebase } = decodedToken;

    if (!email) {
      return errorResponse(res, "Email not provided by social provider", 400);
    }

    // Map Firebase provider to our AuthProvider enum
    const signInProvider = firebase?.sign_in_provider;
    let provider = "GOOGLE"; // Default to Google if it's one of them
    if (signInProvider === "apple.com") provider = "APPLE";
    else if (signInProvider === "phone") provider = "PHONE";
    else if (signInProvider === "password") provider = "EMAIL";

    // Find or create user
    let user = await prisma.user.findFirst({
      where: {
        OR: [{ email }, { firebaseUid: uid }],
      },
      include: {
        profile: true,
        astrologicalProfile: true,
      },
    });

    if (!user) {
      // Create new user (social logins are pre-verified)
      user = await prisma.user.create({
        data: {
          email,
          firebaseUid: uid,
          provider: provider,
          password: await bcrypt.hash(Math.random().toString(36), 10), // Random password for social users
          isVerified: true,
          isOnboarded: false,
          profile: {
            create: {
              fullName: name || "Social User",
              profileImage: picture,
              dateOfBirth: new Date("1990-01-01"), // Placeholder, user should update later
              gender: "Not Specified", // Placeholder
            },
          },
          astrologicalProfile: {
            create: {},
          },
        },
        include: {
          profile: true,
          astrologicalProfile: true,
        },
      });

      // Optionally generate initial matches if needed
      try {
        await generateMatchesForUser(user.id);
      } catch (err) {
        console.error("Match generation failed for social user:", err);
      }
    } else {
      // Update existing user with firebaseUid and provider if not set
      if (!user.firebaseUid || user.provider === "EMAIL") {
        user = await prisma.user.update({
          where: { id: user.id },
          data: {
            firebaseUid: uid,
            provider: provider,
          },
          include: {
            profile: true,
            astrologicalProfile: true,
          },
        });
      }
    }

    // Create tokens
    const accessToken = createAccessToken({ userId: user.id });
    const refreshTokenString = createRefreshTokenString();
    const refreshExpiresAt = new Date(
      Date.now() + REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
    );

    await upsertRefreshToken(user.id, refreshTokenString, refreshExpiresAt);

    // Fetch safe user data
    const safeUser = {
      id: user.id,
      email: user.email,
      isOnboarded: user.isOnboarded,
      profile: user.profile,
      astrologicalProfile: user.astrologicalProfile,
    };

    return successResponse(
      res,
      {
        user: safeUser,
        accessToken,
        refreshToken: refreshTokenString,
      },
      "Social login successful",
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
    const auth = req.user;
    const {
      fullName,
      gender,
      dateOfBirth,
      timeOfBirth,
      locationOfBirth,
      bio,
      profileImage,
      country,
      phoneNumber,
      hobbies,
      interests,
      socialActivities,
      soulmateBelief,
      loveLanguages,
      relationshipType,
      sharedSpirituality,
      independenceInLove,
      compatibilityFocus,
    } = req.body;

    const user = await prisma.user.findUnique({
      where: { id: auth.id },
      include: { profile: true },
    });

    if (!user) return notFoundResponse(res, "User not found");

    await prisma.$transaction(async (tx) => {
      // 1. Update Profile
      await tx.userProfile.update({
        where: { userId: auth.id },
        data: {
          fullName,
          gender,
          dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
          timeOfBirth,
          locationOfBirth,
          bio,
          profileImage,
          country,
          phoneNumber,
        },
      });

      // 2. Connect Lifestyle (Hobbies, Interests, Activities)
      if (hobbies || interests || socialActivities) {
        await tx.user.update({
          where: { id: auth.id },
          data: {
            ...(hobbies && {
              hobbies: { connect: hobbies.map((id) => ({ id })) },
            }),
            ...(interests && {
              interests: { connect: interests.map((id) => ({ id })) },
            }),
            ...(socialActivities && {
              socialActivities: {
                connect: socialActivities.map((id) => ({ id })),
              },
            }),
          },
        });
      }

      // 3. Upsert Preferences
      await tx.preferences.upsert({
        where: { userId: auth.id },
        create: {
          userId: auth.id,
          soulmateBelief,
          loveLanguages,
          relationshipType,
          sharedSpirituality,
          independenceInLove,
          compatibilityFocus,
        },
        update: {
          soulmateBelief,
          loveLanguages,
          relationshipType,
          sharedSpirituality,
          independenceInLove,
          compatibilityFocus,
        },
      });

      // 4. Mark as Onboarded
      await tx.user.update({
        where: { id: auth.id },
        data: { isOnboarded: true },
      });
    });

    // 5. Trigger Async Operations (Astro Profile & Matches)
    const updatedProfile = await prisma.userProfile.findUnique({
      where: { userId: auth.id },
    });

    // Generate Astro Profile
    // Generate Astro Profile
    try {
      // Format dateOfBirth as YYYY-MM-DD so OpenAI receives a clean date string
      const profileForAstro = {
        ...updatedProfile,
        dateOfBirth: updatedProfile?.dateOfBirth
          ? new Date(updatedProfile.dateOfBirth).toISOString().split("T")[0]
          : null,
      };

      const astroData = await generateAstroProfile(profileForAstro);
      if (astroData) {
        await prisma.astrologicalProfile.upsert({
          where: { userId: auth.id },
          update: astroData,
          create: { ...astroData, userId: auth.id },
        });

        const signature = generateEnergySignature({
          sunSign: astroData.sunSign,
          moonSign: astroData.moonSign,
        });

        await prisma.userProfile.update({
          where: { userId: auth.id },
          data: { energySignature: signature },
        });

        // Generate initial horoscopes after onboarding astro profile is set
        generateInitialHoroscopesForUser(auth.id).catch((err) => {
          console.error("Failed to generate initial horoscopes in background:", err);
        });
      } else {
        console.error(`[completeOnboarding] generateAstroProfile returned null for user ${auth.id}.`);
      }
    } catch (err) {
      console.error("Onboarding: Astro profile generation failed:", err);
    }

    // Generate Matches
    try {
      generateMatchesForUser(auth.id).catch((err) => {
        console.error("Onboarding: Match generation failed:", err);
      });
    } catch (err) {
      console.error("Onboarding: Match generation failed:", err);
    }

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
    const { email } = req.body || {};
    if (!email) {
      return validationErrorResponse(res, [
        { field: "email", message: "Email is required" },
      ]);
    }
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return successResponse(
        res,
        { isUnique: false },
        "Email is already registered",
      );
    }
    return successResponse(res, { isUnique: true }, "Email is unique");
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
    if (!phoneNumber) {
      return validationErrorResponse(res, [
        { field: "phoneNumber", message: "Phone number is required" },
      ]);
    }
    const existing = await prisma.userProfile.findUnique({
      where: { phoneNumber },
    });
    if (existing) {
      return successResponse(
        res,
        { isUnique: false },
        "Phone number is already registered",
      );
    }
    return successResponse(res, { isUnique: true }, "Phone number is unique");
  } catch (err) {
    console.error("Check phone error:", err);
    return errorResponse(res, "Failed to check phone number uniqueness");
  }
};
