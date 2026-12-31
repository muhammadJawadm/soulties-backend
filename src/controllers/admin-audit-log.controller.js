import prisma from "../prisma/client.js";
import { parsePagination } from "../utils/pagination.util.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
} from "../utils/response.util.js";

/**
 * Get all admin audit logs (protected)
 * Supports optional filtering by adminId via query: /?adminId=xyz
 */
export const getAllAuditLogs = async (req, res) => {
  try {
    const { adminId } = req.query;
    const pg = parsePagination(req.query);

    const logs = await prisma.adminAuditLog.findMany({
      where: adminId ? { adminId } : {},
      select: {
        id: true,
        action: true,
        details: true,
        ipAddress: true,
        createdAt: true,
        admin: {
          select: { id: true, fullName: true, email: true, role: true },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: pg.skip,
      take: pg.take,
    });

    return successResponse(res, logs, "Audit logs fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch audit logs");
  }
};

/**
 * Get single audit log by ID (protected)
 */
export const getAuditLogById = async (req, res) => {
  try {
    const { id } = req.params;
    const log = await prisma.adminAuditLog.findUnique({
      where: { id },
      select: {
        id: true,
        action: true,
        details: true,
        ipAddress: true,
        createdAt: true,
        admin: {
          select: { id: true, fullName: true, email: true, role: true },
        },
      },
    });

    if (!log) return notFoundResponse(res, "Audit log not found");
    return successResponse(res, log, "Audit log fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch audit log");
  }
};

/**
 * Delete single audit log (protected)
 */
export const deleteAuditLog = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.adminAuditLog.findUnique({ where: { id } });
    if (!existing) return notFoundResponse(res, "Audit log not found");

    await prisma.adminAuditLog.delete({ where: { id } });
    return successResponse(res, null, "Audit log deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete audit log");
  }
};

/**
 * Delete all audit logs (protected)
 */
export const deleteAllAuditLogs = async (_req, res) => {
  try {
    await prisma.adminAuditLog.deleteMany();
    return successResponse(res, null, "All audit logs deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete audit logs");
  }
};
