import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import { generateInitialHoroscopesForUser } from "../jobs/astrology.cron.js";

/**
 * Get all updates (public)
 */
export const getAllUpdates = async (_req, res) => {
  try {
    const updates = await prisma.update.findMany({
      select: {
        id: true,
        frequency: true,
        title: true,
        content: true,
        createdAt: true,
        user: {
          select: { id: true },
        },
        breakdowns: {
          select: {
            id: true,
            category: true,
            description: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return successResponse(res, updates, "Updates fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch updates");
  }
};

/**
 * Get current user's updates (protected)
 */
// export const getMyUpdates = async (req, res) => {
//   try {
//     const auth = req.user;
//     const updates = await prisma.update.findMany({
//       where: { userId: auth.id },
//       select: {
//         id: true,
//         frequency: true,
//         title: true,
//         content: true,
//         createdAt: true,
//         breakdowns: {
//           select: {
//             id: true,
//             category: true,
//             description: true,
//           },
//         },
//       },
//       orderBy: { createdAt: "desc" },
//     });

//     return successResponse(res, updates, "Your updates fetched successfully");
//   } catch (err) {
//     console.error(err);
//     return errorResponse(res, "Failed to fetch your updates");
//   }
// };
export const getMyUpdates = async (req, res) => {
  try {
    const auth = req.user;
    const { frequency } = req.query;

    let updates = await prisma.update.findMany({
      where: {
        userId: auth.id,
        ...(frequency
          ? { frequency: frequency.toUpperCase() }
          : {}),
      },
      select: {
        id: true,
        frequency: true,
        title: true,
        content: true,
        createdAt: true,
        breakdowns: {
          select: {
            id: true,
            category: true,
            description: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    if (updates.length === 0) {
      console.log(`[getMyUpdates] No updates found for user ${auth.id}. Generating initial horoscopes...`);
      await generateInitialHoroscopesForUser(auth.id);
      updates = await prisma.update.findMany({
        where: {
          userId: auth.id,
          ...(frequency
            ? { frequency: frequency.toUpperCase() }
            : {}),
        },
        select: {
          id: true,
          frequency: true,
          title: true,
          content: true,
          createdAt: true,
          breakdowns: {
            select: {
              id: true,
              category: true,
              description: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      });
    }

    return successResponse(res, updates, "Your updates fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch your updates");
  }
};

/**
 * Create a new update (protected)
 */
export const createUpdate = async (req, res) => {
  try {
    const auth = req.user;
    const { frequency, title, content, breakdowns = [] } = req.body || {};

    const errors = [];
    if (!frequency)
      errors.push({ field: "frequency", message: "Frequency is required" });
    if (!title) errors.push({ field: "title", message: "Title is required" });
    if (!content)
      errors.push({ field: "content", message: "Content is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const update = await prisma.update.create({
      data: {
        frequency,
        title,
        content,
        userId: auth.id,
        breakdowns: {
          create: breakdowns.map((b) => ({
            category: b.category,
            description: b.description,
          })),
        },
      },
      select: {
        id: true,
        frequency: true,
        title: true,
        content: true,
        createdAt: true,
        breakdowns: {
          select: {
            id: true,
            category: true,
            description: true,
          },
        },
      },
    });

    return successResponse(res, update, "Update created successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to create update");
  }
};

/**
 * Update an existing update (protected)
 */
export const updateUpdate = async (req, res) => {
  try {
    const auth = req.user;
    const { id } = req.params;
    const { frequency, title, content, breakdowns } = req.body || {};

    const existing = await prisma.update.findUnique({ where: { id } });
    if (!existing) return notFoundResponse(res, "Update not found");
    if (existing.userId !== auth.userId)
      return errorResponse(res, "You can only update your own updates");

    const updated = await prisma.update.update({
      where: { id },
      data: {
        frequency,
        title,
        content,
        breakdowns: breakdowns
          ? {
              deleteMany: {}, // remove old breakdowns
              create: breakdowns.map((b) => ({
                category: b.category,
                description: b.description,
              })),
            }
          : undefined,
      },
      select: {
        id: true,
        frequency: true,
        title: true,
        content: true,
        createdAt: true,
        updatedAt: true,
        breakdowns: {
          select: {
            id: true,
            category: true,
            description: true,
          },
        },
      },
    });

    return successResponse(res, updated, "Update updated successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update update");
  }
};

/**
 * Delete an update (protected)
 */
export const deleteUpdate = async (req, res) => {
  try {
    const auth = req.user;
    const { id } = req.params;

    const existing = await prisma.update.findUnique({ where: { id } });
    if (!existing) return notFoundResponse(res, "Update not found");
    if (existing.userId !== auth.userId)
      return errorResponse(res, "You can only delete your own updates");

    await prisma.update.delete({ where: { id } });

    return successResponse(res, null, "Update deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete update");
  }
};
