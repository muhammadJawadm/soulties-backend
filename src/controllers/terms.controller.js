import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

/**
 * Get active Terms and Conditions (latest version)
 */
export const getTermsAndConditions = async (_req, res) => {
  try {
    const terms = await prisma.contentPage.findFirst({
      where: { type: "TERMS_CONDITIONS", isActive: true },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        version: true,
        content: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!terms) return notFoundResponse(res, "No Terms and Conditions found");
    return successResponse(
      res,
      terms,
      "Terms and Conditions fetched successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch Terms and Conditions");
  }
};

/**
 * Create or update Terms and Conditions (protected - admin)
 */
export const createOrUpdateTermsAndConditions = async (req, res) => {
  try {
    const { title = "Terms and Conditions", version, content, isActive = true } = req.body || {};
    const errors = [];

    if (!version)
      errors.push({ field: "version", message: "Version is required" });
    if (!content)
      errors.push({ field: "content", message: "Content is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    // Upsert: update existing TERMS_CONDITIONS page or create a new one
    const terms = await prisma.contentPage.upsert({
      where: { type: "TERMS_CONDITIONS" },
      update: { title, version, content, isActive, updatedAt: new Date() },
      create: { type: "TERMS_CONDITIONS", title, version, content, isActive },
      select: {
        id: true,
        title: true,
        version: true,
        content: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return successResponse(
      res,
      terms,
      "Terms and Conditions created/updated successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to create/update Terms and Conditions");
  }
};
