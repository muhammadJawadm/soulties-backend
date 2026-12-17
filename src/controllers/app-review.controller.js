import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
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
            fullName: true,
            email: true,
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
    if (!rating)
      errors.push({ field: "rating", message: "Rating is required" });
    if (rating < 1 || rating > 5)
      errors.push({
        field: "rating",
        message: "Rating must be between 1 and 5",
      });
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
    if (review.userId !== auth.userId)
      return errorResponse(res, "You can only update your own review");

    const updated = await prisma.appReview.update({
      where: { id },
      data: { rating, comment },
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        updatedAt: true,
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
    if (review.userId !== auth.userId)
      return errorResponse(res, "You can only delete your own review");

    await prisma.appReview.delete({ where: { id } });

    return successResponse(res, null, "Review deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete review");
  }
};
