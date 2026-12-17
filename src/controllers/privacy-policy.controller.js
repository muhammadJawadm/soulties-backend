import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

/**
 * Get active privacy policy
 */
export const getPrivacyPolicy = async (_req, res) => {
  try {
    const policy = await prisma.contentPage.findFirst({
      where: {type: "PRIVACY_POLICY", isActive: true },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        version: true,
        content: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!policy) return notFoundResponse(res, "No privacy policy found");
    return successResponse(res, policy, "Privacy policy fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch privacy policy");
  }
};

/**
 * Create or update privacy policy (protected - admin)
 */
export const createOrUpdatePrivacyPolicy = async (req, res) => {
  try {
    const { version, content, isActive = true } = req.body || {};
    const errors = [];

    if (!version)
      errors.push({ field: "version", message: "Version is required" });
    if (!content)
      errors.push({ field: "content", message: "Content is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    // Mark all previous active policies as inactive if new one is active
    if (isActive) {
      await prisma.privacyPolicy.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      });
    }

    // Create new policy
    const policy = await prisma.privacyPolicy.create({
      data: { version, content, isActive },
      select: {
        id: true,
        version: true,
        content: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return successResponse(
      res,
      policy,
      "Privacy policy created/updated successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to create/update privacy policy");
  }
};
