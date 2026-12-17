import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

// Reusable select for interest responses
const interestSelect = {
  id: true,
  name: true,
  description: true,
  createdAt: true,
  updatedAt: true,
};

/**
 * Get all interests
 */
export const getAllInterests = async (_req, res) => {
  try {
    const interests = await prisma.interest.findMany({
      select: interestSelect,
      orderBy: { createdAt: "desc" },
    });

    return successResponse(res, interests, "Interests fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch interests");
  }
};

/**
 * Get a single interest by ID
 */
export const getInterestById = async (req, res) => {
  try {
    const { id } = req.params;
    const interest = await prisma.interest.findUnique({
      where: { id },
      select: interestSelect,
    });

    if (!interest) return notFoundResponse(res, "Interest not found");
    return successResponse(res, interest, "Interest fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch interest");
  }
};

/**
 * Create a new interest (admin use in future)
 */
export const createInterest = async (req, res) => {
  try {
    const { name, description } = req.body || {};
    const errors = [];
    if (!name) errors.push({ field: "name", message: "Name is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const interest = await prisma.interest.create({
      data: { name, description: description || null },
      select: interestSelect,
    });

    return successResponse(res, interest, "Interest created successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to create interest");
  }
};

/**
 * Update an interest
 */
export const updateInterest = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body || {};

    const interest = await prisma.interest.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
      },
      select: interestSelect,
    });

    return successResponse(res, interest, "Interest updated successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update interest");
  }
};

/**
 * Delete an interest
 */
export const deleteInterest = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.interest.delete({ where: { id } });
    return successResponse(res, null, "Interest deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete interest");
  }
};

/**
 * Get current user's interests
 */
export const getUserInterests = async (req, res) => {
  try {
    const auth = req.user;
    const user = await prisma.user.findUnique({
      where: { id: auth.id },
      select: {
        interests: {
          select: { id: true, name: true, description: true },
        },
      },
    });

    if (!user) return notFoundResponse(res, "User not found");
    return successResponse(res, user.interests, "User interests fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch user interests");
  }
};

/**
 * Add interest to current user
 */
export const addUserInterest = async (req, res) => {
  try {
    const auth = req.user;
    const { interestId } = req.body || {};
    const errors = [];
    if (!interestId)
      errors.push({ field: "interestId", message: "Interest ID is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const user = await prisma.user.update({
      where: { id: auth.id },
      data: {
        interests: { connect: { id: interestId } },
      },
      select: {
        id: true,
        interests: { select: { id: true, name: true, description: true } },
      },
    });

    return successResponse(res, user.interests, "Interest added to user successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to add interest to user");
  }
};

/**
 * Remove interest from current user
 */
export const removeUserInterest = async (req, res) => {
  try {
    const auth = req.user;
    const { interestId } = req.body || {};
    const errors = [];
    if (!interestId)
      errors.push({ field: "interestId", message: "Interest ID is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const user = await prisma.user.update({
      where: { id: auth.id },
      data: {
        interests: { disconnect: { id: interestId } },
      },
      select: {
        id: true,
        interests: { select: { id: true, name: true, description: true } },
      },
    });

    return successResponse(res, user.interests, "Interest removed from user successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to remove interest from user");
  }
};
