import prisma from "../prisma/client.js";
import bcrypt from "bcryptjs";
import { successResponse, errorResponse, notFoundResponse, validationErrorResponse } from "../utils/response.util.js";
import { calculateMatchDetails, generateEnergySignature, generateMatchesForUser } from "../utils/matchService.utils.js";
import { generateAstroProfile } from "../utils/openai.util.js";
import { generateInitialHoroscopesForUser } from "../jobs/astrology.cron.js";

/**
 * Get all users
 */
export const getAllUsers = async (_req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        question: true,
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
          select: {
            plan: { select: { name: true, price: true } },
            billingCycle: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return successResponse(res, users, "Users fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch users");
  }
};

/**
 * Get a user by ID (protected)
 */
export const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await prisma.user.findUnique({
      where: { id },
      include: {
        profile: true,
        astrologicalProfile: true,
        preferences: true,
        subscription: {
          include: { plan: true },
        },
        privacySettings: true,
        Lifestyle: {
          include: {
            hobbies: true,
            interests: true,
            activities: true,
          },
        },
        UserImage: true,
        matches: {
          include: {
            matchedUser: {
              select: {
                id: true,
                email: true,
                profile: {
                  select: {
                    fullName: true,
                    profileImage: true,
                  },
                },
              },
            },
          },
        },
        Update: {
          include: {
            breakdowns: true,
          },
        },
      },
    });

    if (!user) return notFoundResponse(res, "User not found");

    let compatibilityBreakdown = null;
    let compatibilityScore = 0;

    // If a different user is requesting, calculate compatibility
    if (req.user && req.user.id !== user.id) {
      const authUser = await prisma.user.findUnique({
        where: { id: req.user.id },
        include: {
          astrologicalProfile: true,
          preferences: true,
          Lifestyle: {
            include: { hobbies: true, interests: true },
          },
        },
      });

      if (authUser) {
        const matchDetails = calculateMatchDetails(authUser, user);
        compatibilityBreakdown = matchDetails.breakdown;
        compatibilityScore = matchDetails.score;
      }
    }

    return successResponse(res, {
      ...user,
      compatibilityBreakdown,
      compatibilityScore,
    }, "User fetched successfully");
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
    const auth = req.user;

    const user = await prisma.user.findUnique({
      where: { id: auth.id },
      include: {
        profile: true,
        astrologicalProfile: true,
        preferences: true,
        subscription: {
          include: {
            plan: true,
          },
        },
        socialActivities: true,
        privacySettings: true,
        Lifestyle: {
          include: {
            hobbies: true,
            interests: true,
            activities: true,
          },
        },
        UserImage: true,
      },
    });

    if (!user) return notFoundResponse(res, "User not found");

    return successResponse(res, user, "Full profile fetched successfully");
  } catch (err) {
    console.error("🔥 Error fetching profile:", err);
    return errorResponse(res, "Failed to fetch profile");
  }
};

/**
 * Update profile (protected)
 */
export const updateProfile = async (req, res) => {
  try {
    const auth = req.user;
    const updates = req.body || {};
    delete updates.password;
    const { email, phoneNumber, question, dateOfBirth, timeOfBirth, locationOfBirth, ...rest } = updates;
    const user = await prisma.user.update({
      where: { id: auth.id },
      data: {
        ...(email && { email }),
        ...(question !== undefined && { question }),

        profile: {
          update: {
            ...(phoneNumber && { phoneNumber }),
            ...(dateOfBirth && { dateOfBirth: new Date(dateOfBirth) }),
            ...(timeOfBirth && { timeOfBirth }),
            ...(locationOfBirth && { locationOfBirth }),
            ...rest,
          },
        },
      },
      include: {
        profile: true,
      },
    });

    let finalUser = user;
    let astroUpdated = false;

    if (dateOfBirth || timeOfBirth || locationOfBirth) {
      try {
   
        const profileForAstro = {
          ...user.profile,
          dateOfBirth: user.profile.dateOfBirth
            ? new Date(user.profile.dateOfBirth).toISOString().split("T")[0]
            : null,
        };

        const astroData = await generateAstroProfile(profileForAstro);
        if (astroData) {
          // Clear stale astrology updates (horoscopes)
          await prisma.update.deleteMany({
            where: { userId: auth.id },
          });

          // Clear stale pending matches and compatibility suggestions
          await prisma.match.deleteMany({
            where: { userId: auth.id, status: "PENDING" },
          });
          await prisma.compatibilitySuggestion.deleteMany({
            where: { userId: auth.id },
          });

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

          generateInitialHoroscopesForUser(auth.id).catch((err) => {
            console.error("Failed to generate initial horoscopes in background:", err);
          });
          generateMatchesForUser(auth.id).catch((err) => {
            console.error("Failed to generate matches in background after DOB update:", err);
          });

          astroUpdated = true;

          finalUser = await prisma.user.findUnique({
            where: { id: auth.id },
            include: {
              profile: true,
              astrologicalProfile: true,
              Update: {
                include: {
                  breakdowns: true,
                },
              },
            },
          });
        } else {
          console.error(
            `[updateProfile] generateAstroProfile returned null for user ${auth.id}. OpenAI may have failed or returned invalid data.`
          );
        }
      } catch (astroErr) {
        console.error(
          `[updateProfile] Failed to regenerate astrology data for user ${auth.id}:`,
          astroErr
        );
      }
    }

    return successResponse(
      res,
      { ...finalUser, astroUpdated },
      "Profile updated successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update profile");
  }
};

/**
 * Change password (protected)
 */
export const changePassword = async (req, res) => {
  try {
    const auth = req.user;
    const { oldPassword, newPassword } = req.body || {};
    const errors = [];
    if (!oldPassword)
      errors.push({ field: "oldPassword", message: "Old password required" });
    if (!newPassword)
      errors.push({ field: "newPassword", message: "New password required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const user = await prisma.user.findUnique({ where: { id: auth.id } });
    if (!user) return notFoundResponse(res, "User not found");

    const valid = await bcrypt.compare(oldPassword, user.password);
    if (!valid) return unauthorizedResponse(res, "Old password is incorrect");

    const hashed = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: auth.id },
      data: { password: hashed },
    });

    await prisma.userToken.updateMany({
      where: { userId: auth.id },
      data: { isValid: false },
    });

    return successResponse(res, null, "Password changed successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to change password");
  }
};

/**
 * Delete account (protected)
 */
export const deleteAccount = async (req, res) => {
  try {
    const auth = req.user;
    await prisma.user.delete({ where: { id: auth.id } });
    return successResponse(res, null, "Account deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete account");
  }
};
