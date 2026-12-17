import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

/**
 * Get all active content pages
 */
export const getAllContentPages = async (_req, res) => {
  try {
    const pages = await prisma.contentPage.findMany({
      where: { isActive: true },
      select: {
        id: true,
        title: true,
        type: true,
        content: true,
        version: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return successResponse(res, pages, "Content pages fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch content pages");
  }
};

/**
 * Get a single content page by type (e.g., ABOUT_US, ONBOARDING)
 */
export const getContentPageByType = async (req, res) => {
  try {
    const { type } = req.params;
    const page = await prisma.contentPage.findUnique({
      where: { type },
      select: {
        id: true,
        title: true,
        type: true,
        content: true,
        version: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!page) return notFoundResponse(res, "Content page not found");
    return successResponse(res, page, "Content page fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch content page");
  }
};

/**
 * Create a new content page (Admin only)
 */
export const createContentPage = async (req, res) => {
  try {
    const auth = req.admin;
    const { type, content, version, isActive = true } = req.body || {};
    const errors = [];
    if (!type) errors.push({ field: "type", message: "Type is required" });
    if (!content)
      errors.push({ field: "content", message: "Content is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const page = await prisma.contentPage.create({
      data: {
        title: type,
        type,
        content,
        version,
        isActive,
        adminId: auth.adminId || null,
      },
      select: {
        id: true,
        title: true,
        type: true,
        content: true,
        version: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return successResponse(res, page, "Content page created successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to create content page");
  }
};

/**
 * Update content page by type (Admin only)
 */
export const updateContentPage = async (req, res) => {
  try {
    const auth = req.admin;
    const { type } = req.params;
    const { title, content, version, isActive } = req.body || {};

    const existing = await prisma.contentPage.findUnique({ where: { type } });
    if (!existing) return notFoundResponse(res, "Content page not found");

    const page = await prisma.contentPage.update({
      where: { type },
      data: {
        ...(title !== undefined && { title }),
        ...(content !== undefined && { content }),
        ...(version !== undefined && { version }),
        ...(isActive !== undefined && { isActive }),
        adminId: auth?.adminId || null,
      },
      select: {
        id: true,
        title: true,
        type: true,
        content: true,
        version: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return successResponse(res, page, "Content page updated successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update content page");
  }
};


/**
 * Delete content page by type (Admin only)
 */
export const deleteContentPage = async (req, res) => {
  try {
    const { type } = req.params;
    await prisma.contentPage.delete({ where: { type } });
    return successResponse(res, null, "Content page deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete content page");
  }
};
