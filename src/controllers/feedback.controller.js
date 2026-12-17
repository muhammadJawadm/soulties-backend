import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

/**
 * Create feedback (protected)
 */
export const createFeedback = async (req, res) => {
  try {
    const auth = req.user;
    const { message } = req.body || {};

    if (!message) {
      return validationErrorResponse(res, [
        { field: "message", message: "Feedback message is required" },
      ]);
    }

    const feedback = await prisma.feedback.create({
      data: {
        message,
        userId: auth.id,
      },
      select: {
        id: true,
        message: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            email: true,
            profile: {
              select: {
                fullName: true,
                phoneNumber: true,
              },
            },
          },
        },
      },
    });

    return successResponse(res, feedback, "Feedback submitted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to submit feedback");
  }
};

/**
 * Get all feedback (admin only)
 */
export const getAllFeedback = async (_req, res) => {
  try {
    const feedbacks = await prisma.feedback.findMany({
      select: {
        id: true,
        message: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            email: true,
            profile: {
              select: {
                fullName: true,
                phoneNumber: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return successResponse(res, feedbacks, "Feedbacks fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch feedbacks");
  }
};

/**
 * Get feedback by ID (admin only)
 */
export const getFeedbackById = async (req, res) => {
  try {
    const { id } = req.params;

    const feedback = await prisma.feedback.findUnique({
      where: { id },
      select: {
        id: true,
        message: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            email: true,
            profile: {
              select: {
                fullName: true,
                phoneNumber: true,
              },
            },
          },
        },
      },
    });

    if (!feedback) return notFoundResponse(res, "Feedback not found");
    return successResponse(res, feedback, "Feedback fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch feedback");
  }
};

/**
 * Delete feedback (admin only)
 */
export const deleteFeedback = async (req, res) => {
  try {
    const { id } = req.params;

    const feedback = await prisma.feedback.delete({
      where: { id },
    });

    if (!feedback) return notFoundResponse(res, "Feedback not found");
    return successResponse(res, null, "Feedback deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete feedback");
  }
};
