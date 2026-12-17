import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

/**
 * Create a new blog (protected - admin only)
 */
export const createBlog = async (req, res) => {
  try {
    const adminId = req.adminId;
    const { title, content, image, tags, isPublished = false } = req.body || {};

    const errors = [];
    if (!title) errors.push({ field: "title", message: "Title is required" });
    if (!content) errors.push({ field: "content", message: "Content is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    // Auto-generate slug from title
    const slug = title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-");

    // Check slug uniqueness
    const existing = await prisma.blog.findUnique({ where: { slug } });
    if (existing) {
      return errorResponse(
        res,
        "A blog with a similar title already exists. Please use a different title.",
        400
      );
    }

    const blog = await prisma.blog.create({
      data: {
        title,
        content,
        slug,
        image: image || null,
        tags: Array.isArray(tags) ? tags : tags ? [tags] : [],
        isPublished,
        publishedAt: isPublished ? new Date() : null,
        adminId,
      },
      select: {
        id: true,
        title: true,
        slug: true,
        image: true,
        content: true,
        tags: true,
        isPublished: true,
        createdAt: true,
        updatedAt: true,
        publishedAt: true,
        admin: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });

    return successResponse(res, blog, "Blog created successfully", 201);
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to create blog");
  }
};


/**
 * Get all blogs (public)
 */
export const getAllBlogs = async (_req, res) => {
  try {
    const blogs = await prisma.blog.findMany({
      select: {
        id: true,
        title: true,
        slug: true,
        image: true,
        content: true,
        tags: true,
        isPublished: true,
        createdAt: true,
        updatedAt: true,
        publishedAt: true,
        admin: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return successResponse(res, blogs, "Blogs fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch blogs");
  }
};

/**
 * Get single blog by slug (public)
 */
export const getBlogBySlug = async (req, res) => {
  try {
    const { slug } = req.params;

    const blog = await prisma.blog.findUnique({
      where: { slug },
      select: {
        id: true,
        title: true,
        content: true,
        slug: true,
        image: true,
        tags: true,
        isPublished: true,
        createdAt: true,
        updatedAt: true,
        publishedAt: true,
        admin: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });

    if (!blog) return notFoundResponse(res, "Blog not found");

    return successResponse(res, blog, "Blog fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch blog");
  }
};

/**
 * Delete single blog (protected - admin only)
 */
export const deleteBlog = async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await prisma.blog.findUnique({ where: { id } });
    if (!existing) return notFoundResponse(res, "Blog not found");

    await prisma.blog.delete({ where: { id } });

    return successResponse(res, null, "Blog deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete blog");
  }
};

/**
 * Delete all blogs (protected - admin only)
 */
export const deleteAllBlogs = async (_req, res) => {
  try {
    await prisma.blog.deleteMany();

    return successResponse(res, null, "All blogs deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete blogs");
  }
};
