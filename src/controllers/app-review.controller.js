import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  forbiddenResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

/**
 * Get all reviews (Admin only in future)
 */
export const getAllReviews = async (_req, res) => {
  try {
    const reviews = await prisma.appReview.findMany({
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            profile: { select: { fullName: true, profileImage: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return successResponse(res, reviews, "Reviews fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch reviews");
  }
};

/**
 * Get current user's reviews (protected)
 */
export const getMyReviews = async (req, res) => {
  try {
    const auth = req.user;
    const reviews = await prisma.appReview.findMany({
      where: { userId: auth.id },
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return successResponse(res, reviews, "Your reviews fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch your reviews");
  }
};

/**
 * Create a review (protected)
 */
export const createReview = async (req, res) => {
  try {
    const auth = req.user;
    const { rating, comment } = req.body || {};
    const errors = [];
    if (!Number.isInteger(rating) || rating < 1 || rating > 5)
      errors.push({
        field: "rating",
        message: "Rating must be a whole number between 1 and 5",
      });
    if (comment !== undefined && comment !== null && (typeof comment !== "string" || comment.length > 2000))
      errors.push({ field: "comment", message: "Comment must be 2000 characters or fewer" });
    if (errors.length) return validationErrorResponse(res, errors);

    const review = await prisma.appReview.create({
      data: {
        rating,
        comment,
         user: {
      connect: { id: auth.id }
    }
      },
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
      },
    });

    return successResponse(res, review, "Review submitted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to create review");
  }
};

/**
 * Update a review (protected)
 */
export const updateReview = async (req, res) => {
  try {
    const auth = req.user;
    const { id } = req.params;
    const { rating, comment } = req.body || {};

    const review = await prisma.appReview.findUnique({ where: { id } });
    if (!review) return notFoundResponse(res, "Review not found");
    if (review.userId !== auth.id)
      return forbiddenResponse(res, "You can only update your own review");

    const updated = await prisma.appReview.update({
      where: { id },
      data: {
        ...(Number.isInteger(rating) && rating >= 1 && rating <= 5 && { rating }),
        ...(typeof comment === "string" && { comment: comment.slice(0, 2000) }),
      },
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
      },
    });

    return successResponse(res, updated, "Review updated successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update review");
  }
};

/**
 * Delete a review (protected)
 */
export const deleteReview = async (req, res) => {
  try {
    const auth = req.user;
    const { id } = req.params;

    const review = await prisma.appReview.findUnique({ where: { id } });
    if (!review) return notFoundResponse(res, "Review not found");
    if (review.userId !== auth.id)
      return forbiddenResponse(res, "You can only delete your own review");

    await prisma.appReview.delete({ where: { id } });

    return successResponse(res, null, "Review deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete review");
  }
};
