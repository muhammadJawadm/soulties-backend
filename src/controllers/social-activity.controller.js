import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

/**
 * Create a new social activity (protected)
 */
export const createSocialActivity = async (req, res) => {
  try {
    const { name, section } = req.body;

    if (!name) return errorResponse(res, "Name is required");

    const existing = await prisma.socialActivity.findUnique({
      where: { name },
    });
    if (existing) return errorResponse(res, "Social activity already exists");

    const activity = await prisma.socialActivity.create({
      data: {
        name,
        section,
      },
    });

    return successResponse(
      res,
      activity,
      "Social activity created successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to create social activity");
  }
};

/**
 * Update a social activity by ID (protected)
 */
export const updateSocialActivity = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, section } = req.body;

    const existing = await prisma.socialActivity.findUnique({ where: { id } });
    if (!existing) return notFoundResponse(res, "Social activity not found");

    const updated = await prisma.socialActivity.update({
      where: { id },
      data: {
        name: name ?? existing.name,
        section: section ?? existing.section,
      },
    });

    return successResponse(
      res,
      updated,
      "Social activity updated successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update social activity");
  }
};

/**
 * Get all social activities (public)
 */
export const getAllSocialActivities = async (_req, res) => {
  try {
    const activities = await prisma.socialActivity.findMany({
      select: {
        id: true,
        name: true,
        section: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return successResponse(
      res,
      activities,
      "Social activities fetched successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch social activities");
  }
};

/**
 * Get single social activity by ID (public)
 */
export const getSocialActivityById = async (req, res) => {
  try {
    const { id } = req.params;

    const activity = await prisma.socialActivity.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        section: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });

    if (!activity) return notFoundResponse(res, "Social activity not found");

    return successResponse(
      res,
      activity,
      "Social activity fetched successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch social activity");
  }
};

/**
 * Delete single social activity (protected)
 */
export const deleteSocialActivity = async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await prisma.socialActivity.findUnique({ where: { id } });
    if (!existing) return notFoundResponse(res, "Social activity not found");

    await prisma.socialActivity.delete({ where: { id } });

    return successResponse(res, null, "Social activity deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete social activity");
  }
};

/**
 * Delete all social activities (protected - admin only)
 */
export const deleteAllSocialActivities = async (_req, res) => {
  try {
    await prisma.socialActivity.deleteMany();

    return successResponse(
      res,
      null,
      "All social activities deleted successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete social activities");
  }
};

/**
 * Get social activities of current logged-in user (protected)
 */
export const getUserSocialActivities = async (req, res) => {
  try {
    const auth = req.user;
    const user = await prisma.user.findUnique({
      where: { id: auth.id },
      select: {
        socialActivities: { select: { id: true, name: true, section: true } },
      },
    });

    if (!user) return notFoundResponse(res, "User not found");
    return successResponse(
      res,
      user.socialActivities,
      "User social activities fetched successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch user social activities");
  }
};

/**
 * Add social activity to current user (protected)
 */
export const addUserSocialActivity = async (req, res) => {
  try {
    const auth = req.user;
    const { socialActivityId } = req.body || {};
    const errors = [];
    if (!socialActivityId)
      errors.push({ field: "socialActivityId", message: "Social Activity ID is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const user = await prisma.user.update({
      where: { id: auth.id },
      data: {
        socialActivities: { connect: { id: socialActivityId } },
      },
      select: { id: true, socialActivities: { select: { id: true, name: true, section: true } } },
    });

    return successResponse(
      res,
      user.socialActivities,
      "Social activity added to user successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to add social activity to user");
  }
};

/**
 * Remove social activity from current user (protected)
 */
export const removeUserSocialActivity = async (req, res) => {
  try {
    const auth = req.user;
    const { socialActivityId } = req.body || {};
    const errors = [];
    if (!socialActivityId)
      errors.push({ field: "socialActivityId", message: "Social Activity ID is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const user = await prisma.user.update({
      where: { id: auth.id },
      data: {
        socialActivities: { disconnect: { id: socialActivityId } },
      },
      select: { id: true, socialActivities: { select: { id: true, name: true, section: true } } },
    });

    return successResponse(
      res,
      user.socialActivities,
      "Social activity removed from user successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to remove social activity from user");
  }
};
