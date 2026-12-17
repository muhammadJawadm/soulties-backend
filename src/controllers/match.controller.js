import prisma from "../prisma/client.js";
import {
  calculateMatchDetails,
  generateMatchesForUser,
} from "../utils/matchService.utils.js";
import { getPromptOfTheWeek } from "../utils/promptService.utils.js";
import {
  errorResponse,
  notFoundResponse,
  successResponse,
} from "../utils/response.util.js";

export const getUserMatches = async (req, res) => {
  try {
    const auth = req.user;

    const userProfile = await prisma.user.findUnique({
      where: { id: auth.id },
      include: {
        astrologicalProfile: true,
        preferences: true,
        Lifestyle: {
          include: { hobbies: true, interests: true, activities: true },
        },
      },
    });

    let matches = await prisma.compatibilitySuggestion.findMany({
      where: {
        userId: auth.id,
        percentage: { gte: 20 },
        suggestedUser: {
          matchedWithMe: {
            none: {
              userId: auth.id,
              status: "CONNECTED",
            },
          },
        },
      },
      select: {
        id: true,
        percentage: true,
        description: true,
        generatedAt: true,

        suggestedUser: {
          select: {
            id: true,
            email: true,
            question: true,
            profile: {
              select: {
                fullName: true,
                gender: true,
                profileImage: true,
                energySignature: true,
              },
            },

            astrologicalProfile: {
              select: {
                sunSign: true,
                moonSign: true,
                risingSign: true,
                venusSign: true,
                marsSign: true,
              },
            },

            preferences: true,
            Lifestyle: {
              include: { hobbies: true, interests: true, activities: true },
            },

            Update: {
              include: {
                breakdowns: true,
              },
            },
          },
        },
      },
      orderBy: {
        percentage: "desc",
      },
    });

    // If no suggestions are found in the database, attempt to generate them on the fly
    if (matches.length === 0) {
      console.log(
        `[getUserMatches] No matches found in DB for user ${auth.id}. Generating on the fly...`,
      );
      await generateMatchesForUser(auth.id);

      // Re-query compatibility suggestions after generation
      matches = await prisma.compatibilitySuggestion.findMany({
        where: {
          userId: auth.id,
          percentage: { gte: 20 },
          suggestedUser: {
            matchedWithMe: {
              none: {
                userId: auth.id,
                status: "CONNECTED",
              },
            },
          },
        },
        select: {
          id: true,
          percentage: true,
          description: true,
          generatedAt: true,

          suggestedUser: {
            select: {
              id: true,
              email: true,
              question: true,
              profile: {
                select: {
                  fullName: true,
                  gender: true,
                  profileImage: true,
                  energySignature: true,
                },
              },

              astrologicalProfile: {
                select: {
                  sunSign: true,
                  moonSign: true,
                  risingSign: true,
                  venusSign: true,
                  marsSign: true,
                },
              },

              preferences: true,
              Lifestyle: {
                include: { hobbies: true, interests: true, activities: true },
              },

              Update: {
                include: {
                  breakdowns: true,
                },
              },
            },
          },
        },
        orderBy: {
          percentage: "desc",
        },
      });
    }

    const currentPrompt = await getPromptOfTheWeek();

    // Enhance matches with detailed breakdown and orbit info
    const enrichedMatches = matches.map((match) => {
      const candidateProfile = match.suggestedUser;

      // Calculate breakdown and orbit on the fly
      const { breakdown, orbit, energySignature } = calculateMatchDetails(
        userProfile,
        candidateProfile,
      );

      return {
        id: match.id,
        percentage: match.percentage,
        orbit,
        energySignature,
        isBlurred: true,
        suggestedUser: {
          id: candidateProfile.id,
          profile: candidateProfile.profile,
          astrologicalProfile: candidateProfile.astrologicalProfile,
        },
      };
    });

    return successResponse(
      res,
      enrichedMatches,
      "Matches fetched successfully",
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch matches");
  }
};

/**
 * Get details of a specific match (protected)
 */
export const getMatchById = async (req, res) => {
  try {
    const auth = req.user;
    const { matchId } = req.params;
    console.log("**************************", auth);
    console.log("**************************", matchId);

    const userProfile = await prisma.user.findUnique({
      where: { id: auth.id },
      include: {
        astrologicalProfile: true,
        preferences: true,
        Lifestyle: {
          include: { hobbies: true, interests: true, activities: true },
        },
      },
    });

    const match = await prisma.compatibilitySuggestion.findFirst({
      where: {
        id: matchId,
        userId: auth.id,
      },
      select: {
        id: true,
        percentage: true,
        description: true,
        generatedAt: true,

        suggestedUser: {
          select: {
            id: true,
            email: true,
            question: true,
            profile: {
              select: {
                fullName: true,
                gender: true,
                profileImage: true,
                energySignature: true,
              },
            },

            astrologicalProfile: {
              select: {
                sunSign: true,
                moonSign: true,
                risingSign: true,
                venusSign: true,
                marsSign: true,
              },
            },

            preferences: true,
            Lifestyle: {
              include: { hobbies: true, interests: true, activities: true },
            },

            Update: {
              include: {
                breakdowns: true,
              },
            },
          },
        },
      },
    });

    if (!match) return notFoundResponse(res, "Match not found");

    const candidateProfile = match.suggestedUser;
    const { breakdown, orbit, energySignature } = calculateMatchDetails(
      userProfile,
      candidateProfile,
    );

    let finalDescription = match.description;
    if (finalDescription && finalDescription.startsWith("Match:")) {
      const { generateCompatibilityExplanation } =
        await import("../utils/openai.util.js");
      finalDescription = await generateCompatibilityExplanation(
        userProfile,
        candidateProfile,
        breakdown,
        match.percentage,
      );

      // Update both tables to persist the explanation
      await prisma.$transaction([
        prisma.compatibilitySuggestion.update({
          where: { id: match.id },
          data: { description: finalDescription },
        }),
        prisma.match.updateMany({
          where: {
            userId: auth.id,
            matchedUserId: candidateProfile.id,
          },
          data: { description: finalDescription },
        }),
      ]);
    }

    const enrichedMatch = {
      id: match.id,
      percentage: match.percentage,
      description: finalDescription,
      compatibilityBreakdown: breakdown,
      generatedAt: match.generatedAt,
      orbit,
      energySignature,
      isBlurred: true,
      suggestedUser: {
        id: candidateProfile.id,
        email: candidateProfile.email,
        profile: candidateProfile.profile,
        astrologicalProfile: candidateProfile.astrologicalProfile,
      },
    };

    return successResponse(res, enrichedMatch, "Match fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch match");
  }
};

/**
 * Get compatibility suggestions
 */
export const getCompatibilitySuggestions = async (req, res) => {
  try {
    const auth = req.user;

    const suggestions = await prisma.compatibilitySuggestion.findMany({
      where: { userId: auth.id },
      orderBy: { percentage: "desc" },
      include: {
        suggestedUser: {
          select: {
            id: true,
            email: true,
            profile: {
              select: {
                fullName: true,
                gender: true,
                dateOfBirth: true,
                country: true,
                profileImage: true,
                images: true,
                bio: true,
                zodiacPreference: true,
                energySignature: true,
              },
            },
            astrologicalProfile: {
              select: {
                sunSign: true,
                moonSign: true,
                risingSign: true,
                venusSign: true,
                marsSign: true,
              },
            },
          },
        },
      },
    });

    return successResponse(
      res,
      suggestions,
      "Suggestions fetched successfully",
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch suggestions");
  }
};

/**
 * Manually trigger match generation
 */
export const generateMatches = async (req, res) => {
  try {
    const auth = req.user;

    const { generateMatchesForUser } =
      await import("../utils/matchService.utils.js");

    const matches = await generateMatchesForUser(auth.id);
    return successResponse(res, matches, "Matches generated successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to generate matches");
  }
};

/**
 * Initiate a connection by answering the prompt
 */
export const connectWithResponse = async (req, res) => {
  try {
    const auth = req.user;
    const { targetUserId, response } = req.body;

    if (!targetUserId || !response) {
      return errorResponse(res, "targetUserId and response are required", 400);
    }

    // 1. Fetch both user profiles for compatibility calculation
    const [currentUser, targetUser] = await Promise.all([
      prisma.user.findUnique({
        where: { id: auth.id },
        include: {
          astrologicalProfile: true,
          preferences: true,
          Lifestyle: { include: { hobbies: true, interests: true } },
        },
      }),
      prisma.user.findUnique({
        where: { id: targetUserId },
        include: {
          astrologicalProfile: true,
          preferences: true,
          Lifestyle: { include: { hobbies: true, interests: true } },
        },
      }),
    ]);

    if (!targetUser) return notFoundResponse(res, "Target user not found");

    // 2. Compute compatibility breakdown
    const { score, breakdown } = calculateMatchDetails(currentUser, targetUser);

    // 3. Fetch current prompt to include it in the message
    const currentPrompt = await getPromptOfTheWeek();
    const formattedMessage = `Question: ${currentPrompt}\n\nAnswer: ${response}`;

    // Use a transaction to ensure both chat and match are created
    const result = await prisma.$transaction(async (tx) => {
      // 4. Create the first chat message (the prompt + response)
      const chatMessage = await tx.chat.create({
        data: {
          senderId: auth.id,
          receiverId: targetUserId,
          message: formattedMessage,
        },
      });

      // 5. Create/Update a Match record with computed breakdown
      const match = await tx.match.upsert({
        where: {
          userId_matchedUserId: {
            userId: auth.id,
            matchedUserId: targetUserId,
          },
        },
        update: {
          status: "PENDING",
          score,
          compatibilityBreakdown: breakdown,
        },
        create: {
          userId: auth.id,
          matchedUserId: targetUserId,
          score,
          status: "PENDING",
          description: "Initiated via Prompt Response",
          compatibilityBreakdown: breakdown,
        },
      });

      return { chatMessage, match };
    });

    return successResponse(res, result, "Connection initiated successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to initiate connection");
  }
};

/**
 * Reveal full candidate details (tapped in orbit)
 */
export const revealCandidateProfile = async (req, res) => {
  try {
    const { candidateId } = req.params;

    const candidate = await prisma.user.findUnique({
      where: { id: candidateId },
      select: {
        id: true,
        email: true,
        profile: {
          select: {
            fullName: true,
            gender: true,
            dateOfBirth: true,
            locationOfBirth: true,
            timeOfBirth: true,
            country: true,
            profileImage: true,
            images: true,
            bio: true,
            zodiacPreference: true,
            energySignature: true,
          },
        },
        astrologicalProfile: true,
        preferences: true,
        Lifestyle: {
          include: { hobbies: true, interests: true, activities: true },
        },
      },
    });

    if (!candidate) return notFoundResponse(res, "Candidate not found");

    const currentPrompt = await getPromptOfTheWeek();

    // Fetch authenticated user to calculate compatibility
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

    let compatibilityBreakdown = null;
    let compatibilityScore = 0;
    if (authUser) {
      const matchDetails = calculateMatchDetails(authUser, candidate);
      compatibilityBreakdown = matchDetails.breakdown;
      compatibilityScore = matchDetails.score;
    }

    return successResponse(
      res,
      {
        ...candidate,
        prompt: currentPrompt,
        message: "Answer Question to Connect with User",
        compatibilityBreakdown,
        compatibilityScore,
      },
      "Candidate profile revealed successfully",
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to reveal candidate profile");
  }
};
