import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

// Reusable select for hobby responses
const hobbySelect = {
  id: true,
  name: true,
  description: true,
  createdAt: true,
  updatedAt: true,
};

/**
 * Get all hobbies
 */
export const getAllHobbies = async (_req, res) => {
  try {
    const hobbies = await prisma.hobby.findMany({
      select: hobbySelect,
      orderBy: { createdAt: "desc" },
    });

    return successResponse(res, hobbies, "Hobbies fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch hobbies");
  }
};

/**
 * Get a single hobby by ID
 */
export const getHobbyById = async (req, res) => {
  try {
    const { id } = req.params;
    const hobby = await prisma.hobby.findUnique({
      where: { id },
      select: hobbySelect,
    });

    if (!hobby) return notFoundResponse(res, "Hobby not found");
    return successResponse(res, hobby, "Hobby fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch hobby");
  }
};

/**
 * Create a new hobby (admin only in future)
 */
export const createHobby = async (req, res) => {
  try {
    const { name, description } = req.body || {};
    const errors = [];
    if (!name) errors.push({ field: "name", message: "Name is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const hobby = await prisma.hobby.create({
      data: { name, description: description || null },
      select: hobbySelect,
    });

    return successResponse(res, hobby, "Hobby created successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to create hobby");
  }
};

/**
 * Update a hobby (admin only in future)
 */
export const updateHobby = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body || {};

    const hobby = await prisma.hobby.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
      },
      select: hobbySelect,
    });

    return successResponse(res, hobby, "Hobby updated successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update hobby");
  }
};

/**
 * Delete a hobby (admin only in future)
 */
export const deleteHobby = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.hobby.delete({ where: { id } });
    return successResponse(res, null, "Hobby deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete hobby");
  }
};

/**
 * Get hobbies of current logged-in user (protected)
 */
export const getUserHobbies = async (req, res) => {
  try {
    const auth = req.user;
    const user = await prisma.user.findUnique({
      where: { id: auth.id },
      select: {
        hobbies: { select: { id: true, name: true, description: true } },
      },
    });

    if (!user) return notFoundResponse(res, "User not found");
    return successResponse(res, user.hobbies, "User hobbies fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch user hobbies");
  }
};

/**
 * Add hobby to current user (protected)
 */
export const addUserHobby = async (req, res) => {
  try {
    const auth = req.user;
    const { hobbyId } = req.body || {};
    const errors = [];
    if (!hobbyId)
      errors.push({ field: "hobbyId", message: "Hobby ID is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const user = await prisma.user.update({
      where: { id: auth.id },
      data: {
        hobbies: { connect: { id: hobbyId } },
      },
      select: {
        id: true,
        hobbies: { select: { id: true, name: true, description: true } },
      },
    });

    return successResponse(res, user.hobbies, "Hobby added to user successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to add hobby to user");
  }
};

/**
 * Remove hobby from current user (protected)
 */
export const removeUserHobby = async (req, res) => {
  try {
    const auth = req.user;
    const { hobbyId } = req.body || {};
    const errors = [];
    if (!hobbyId)
      errors.push({ field: "hobbyId", message: "Hobby ID is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const user = await prisma.user.update({
      where: { id: auth.id },
      data: {
        hobbies: { disconnect: { id: hobbyId } },
      },
      select: {
        id: true,
        hobbies: { select: { id: true, name: true, description: true } },
      },
    });

    return successResponse(res, user.hobbies, "Hobby removed from user successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to remove hobby from user");
  }
};
