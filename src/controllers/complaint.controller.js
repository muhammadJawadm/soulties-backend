import prisma from "../prisma/client.js";
import { parsePagination, pageMeta } from "../utils/pagination.util.js";
import { auditLog } from "../utils/audit.util.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  forbiddenResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

/**
 * safe select for complaint to avoid exposing any sensitive user fields
 */
const safeComplaintSelect = {
  id: true,
  subject: true,
  description: true,
  status: true,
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
};

/**
 * Create a complaint (protected)
 * POST /complaints
 */
export const createComplaint = async (req, res) => {
  try {
    const auth = req.user;
    const { subject, description } = req.body || {};
    const errors = [];

    if (!subject || typeof subject !== "string" || subject.trim() === "") {
      errors.push({ field: "subject", message: "Subject is required" });
    }
    if (
      !description ||
      typeof description !== "string" ||
      description.trim() === ""
    ) {
      errors.push({ field: "description", message: "Description is required" });
    }
    if (errors.length) return validationErrorResponse(res, errors);

    const complaint = await prisma.complaint.create({
      data: {
        subject: subject.trim(),
        description: description.trim(),
        user: { connect: { id: auth.id } },
      },
      select: safeComplaintSelect,
    });

    return successResponse(res, complaint, "Complaint submitted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to submit complaint");
  }
};

/**
 * Get all complaints (admin)
 * GET /complaints
 */
export const getAllComplaints = async (req, res) => {
  try {
    const pg = parsePagination(req.query);
    const where = req.query.status ? { status: String(req.query.status) } : {};
    const [complaints, total] = await Promise.all([
      prisma.complaint.findMany({
        where,
        select: safeComplaintSelect,
        orderBy: { createdAt: "desc" },
        skip: pg.skip,
        take: pg.take,
      }),
      prisma.complaint.count({ where }),
    ]);

    return res.status(200).json({ success: true, message: "Complaints fetched successfully", data: complaints, meta: pageMeta(pg, total) });
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch complaints");
  }
};

/**
 * Get current user's complaints (protected)
 * GET /complaints/me
 */
export const getUserComplaints = async (req, res) => {
  try {
    const auth = req.user;

    const complaints = await prisma.complaint.findMany({
      where: { userId: auth.id },
      select: safeComplaintSelect,
      orderBy: { createdAt: "desc" },
    });

    return successResponse(
      res,
      complaints,
      "Your complaints fetched successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch your complaints");
  }
};

/**
 * Get complaint by id (protected)
 * GET /complaints/:id
 */
export const getComplaintById = async (req, res) => {
  try {
    const { id } = req.params;

    const complaint = await prisma.complaint.findUnique({
      where: { id },
      select: safeComplaintSelect,
    });

    if (!complaint) return notFoundResponse(res, "Complaint not found");

    // allow owner or admin
    const isOwner = complaint.user && req.userId && complaint.user.id === req.userId;
    const isAdmin = Boolean(req.admin && ["ADMIN", "SUPPORT"].includes(req.admin.role));
    if (!isOwner && !isAdmin) return forbiddenResponse(res, "Access denied");

    return successResponse(res, complaint, "Complaint fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch complaint");
  }
};

/**
 * Update complaint (owner can update subject/description while status cannot be changed here)
 * PATCH /complaints/:id
 */
export const updateComplaint = async (req, res) => {
  try {
    const { id } = req.params;
    const { subject, description } = req.body || {};

    const complaint = await prisma.complaint.findUnique({
      where: { id },
      select: { id: true, userId: true, status: true },
    });

    if (!complaint) return notFoundResponse(res, "Complaint not found");

    // only owner allowed to update content (not status)
    if (complaint.userId !== req.userId)
      return forbiddenResponse(res, "Access denied");

    const data = {};
    if (subject && typeof subject === "string" && subject.trim() !== "")
      data.subject = subject.trim();
    if (
      description &&
      typeof description === "string" &&
      description.trim() !== ""
    )
      data.description = description.trim();

    if (Object.keys(data).length === 0) {
      return validationErrorResponse(res, [
        { field: "body", message: "Nothing to update" },
      ]);
    }

    const updated = await prisma.complaint.update({
      where: { id },
      data,
      select: safeComplaintSelect,
    });

    return successResponse(res, updated, "Complaint updated successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update complaint");
  }
};

/**
 * Change complaint status (admin)
 * PATCH /complaints/:id/status
 * body: { status: "Pending" | "In Progress" | "Resolved" | "Rejected" }
 */
export const changeComplaintStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};


    const allowedStatuses = ["Pending", "In Progress", "Resolved", "Rejected"];
    if (!status || !allowedStatuses.includes(status)) {
      return validationErrorResponse(res, [
        {
          field: "status",
          message: `Status must be one of: ${allowedStatuses.join(", ")}`,
        },
      ]);
    }

    const complaint = await prisma.complaint.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!complaint) return notFoundResponse(res, "Complaint not found");

    const updated = await prisma.complaint.update({
      where: { id },
      data: { status },
      select: safeComplaintSelect,
    });

    auditLog(req, "COMPLAINT_STATUS_CHANGED", `${id} → ${status}`);
    return successResponse(
      res,
      updated,
      "Complaint status updated successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update complaint status");
  }
};

/**
 * Delete complaint (owner or admin)
 * DELETE /complaints/:id
 */
export const deleteComplaint = async (req, res) => {
  try {
    const { id } = req.params;

    const complaint = await prisma.complaint.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });

    if (!complaint) return notFoundResponse(res, "Complaint not found");

    const isOwner = req.userId && complaint.userId === req.userId;
    const isAdmin = Boolean(req.admin && ["ADMIN", "SUPPORT"].includes(req.admin.role));

    if (!isOwner && !isAdmin) return forbiddenResponse(res, "Access denied");

    await prisma.complaint.delete({ where: { id } });

    return successResponse(res, null, "Complaint deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete complaint");
  }
};
