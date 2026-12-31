import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import { generateInitialHoroscopesForUser } from "../services/horoscope.service.js";
import { parsePagination } from "../utils/pagination.util.js";
import { auditLog } from "../utils/audit.util.js";
import { UpdateFrequency } from "@prisma/client";

/**
 * Get all updates (admin content team)
 */
export const getAllUpdates = async (req, res) => {
  try {
    const pg = parsePagination(req.query);
    const updates = await prisma.update.findMany({
      skip: pg.skip,
      take: pg.take,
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
    const frequency = req.query.frequency ? String(req.query.frequency).toUpperCase() : null;
    if (frequency && !Object.values(UpdateFrequency).includes(frequency))
      return validationErrorResponse(res, [{ field: "frequency", message: `frequency must be one of: ${Object.values(UpdateFrequency).join(", ")}` }]);

    let updates = await prisma.update.findMany({
      where: {
        userId: auth.id,
        ...(frequency
          ? { frequency }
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
            ? { frequency }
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
    const { userId, frequency, title, content, breakdowns = [] } = req.body || {};

    const errors = [];
    if (!userId) errors.push({ field: "userId", message: "userId is required" });
    if (frequency && !Object.values(UpdateFrequency).includes(frequency))
      errors.push({ field: "frequency", message: `frequency must be one of: ${Object.values(UpdateFrequency).join(", ")}` });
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
        userId,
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

    auditLog(req, "UPDATE_CREATED", `for user ${userId}`);
    return successResponse(res, update, "Update created successfully", 201);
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
    const { id } = req.params;
    const { frequency, title, content, breakdowns } = req.body || {};

    const existing = await prisma.update.findUnique({ where: { id } });
    if (!existing) return notFoundResponse(res, "Update not found");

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
    const { id } = req.params;

    const existing = await prisma.update.findUnique({ where: { id } });
    if (!existing) return notFoundResponse(res, "Update not found");

    await prisma.update.delete({ where: { id } });

    auditLog(req, "UPDATE_DELETED", id);
    return successResponse(res, null, "Update deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete update");
  }
};
