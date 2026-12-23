import prisma from "../prisma/client.js";
import { hashPassword, comparePassword } from "../utils/password.util.js";
import { AdminRole } from "@prisma/client";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  unauthorizedResponse,
  forbiddenResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import { isEmail, normalizeEmail, passwordError, isNonEmptyString } from "../utils/validators.util.js";
import { parsePagination, pageMeta } from "../utils/pagination.util.js";
import { auditLog } from "../utils/audit.util.js";

const adminSelect = {
  id: true,
  fullName: true,
  email: true,
  role: true,
  createdAt: true,
  updatedAt: true,
  profile: { select: { bio: true, avatar: true, phone: true, address: true, country: true } },
};

const isLastSuperAdmin = async (id) => {
  const supers = await prisma.admin.findMany({ where: { role: "ADMIN" }, select: { id: true } });
  return supers.length === 1 && supers[0].id === id;
};

/**
 * Get all admins (ADMIN role only)
 */
export const getAllAdmins = async (req, res) => {
  try {
    const pg = parsePagination(req.query);
    const [admins, total] = await Promise.all([
      prisma.admin.findMany({ select: adminSelect, orderBy: { createdAt: "desc" }, skip: pg.skip, take: pg.take }),
      prisma.admin.count(),
    ]);
    return res.status(200).json({
      success: true,
      message: "Admins fetched successfully",
      data: admins,
      meta: pageMeta(pg, total),
    });
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch admins");
  }
};

/**
 * Get logged-in admin profile
 */
export const getAuthAdminProfile = async (req, res) => {
  try {
    const admin = await prisma.admin.findUnique({ where: { id: req.adminId }, select: adminSelect });
    if (!admin) return notFoundResponse(res, "Admin not found");
    return successResponse(res, admin, "Profile fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch profile");
  }
};

/**
 * Create new admin (ADMIN role only)
 */
export const createAdmin = async (req, res) => {
  try {
    const { fullName, email, password, role, phone } = req.body || {};
    const errors = [];
    if (!isNonEmptyString(fullName, 100)) errors.push({ field: "fullName", message: "Full name is required" });
    if (!isEmail(email)) errors.push({ field: "email", message: "A valid email is required" });
    const pwErr = passwordError(password);
    if (pwErr) errors.push({ field: "password", message: pwErr });
    if (!Object.values(AdminRole).includes(role))
      errors.push({ field: "role", message: `Role must be one of: ${Object.values(AdminRole).join(", ")}` });
    if (errors.length) return validationErrorResponse(res, errors);

    const normalized = normalizeEmail(email);
    if (await prisma.admin.findFirst({ where: { email: { equals: normalized, mode: "insensitive" } }, select: { id: true } }))
      return errorResponse(res, "An admin with this email already exists", 400);

    const admin = await prisma.admin.create({
      data: {
        fullName: fullName.trim(),
        email: normalized,
        password: await hashPassword(password),
        role,
        createdBy: req.adminId,
        ...(phone && { profile: { create: { phone } } }),
      },
      select: adminSelect,
    });
    auditLog(req, "ADMIN_CREATED", `${admin.email} (${admin.role})`);
    return successResponse(res, admin, "Admin created successfully", 201);
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to create admin");
  }
};

/**
 * Update admin (ADMIN role only)
 */
export const updateAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { fullName, email, role, profile } = req.body || {};

    const existing = await prisma.admin.findUnique({ where: { id } });
    if (!existing) return notFoundResponse(res, "Admin not found");

    if (role !== undefined) {
      if (!Object.values(AdminRole).includes(role))
        return validationErrorResponse(res, [{ field: "role", message: "Invalid role" }]);
      if (role !== "ADMIN" && existing.role === "ADMIN" && (await isLastSuperAdmin(id)))
        return forbiddenResponse(res, "Cannot demote the last ADMIN");
    }
    if (email !== undefined) {
      if (!isEmail(email)) return validationErrorResponse(res, [{ field: "email", message: "A valid email is required" }]);
      const clash = await prisma.admin.findFirst({
        where: { email: { equals: normalizeEmail(email), mode: "insensitive" }, NOT: { id } },
        select: { id: true },
      });
      if (clash) return errorResponse(res, "Email already in use", 400);
    }

    const admin = await prisma.admin.update({
      where: { id },
      data: {
        ...(fullName && { fullName: String(fullName).trim() }),
        ...(email && { email: normalizeEmail(email) }),
        ...(role && { role }),
        ...(profile && {
          profile: {
            upsert: {
              create: {
                phone: profile.phone ?? null,
                bio: profile.bio ?? null,
                avatar: profile.avatar ?? null,
                country: profile.country ?? null,
              },
              update: {
                ...(profile.phone !== undefined && { phone: profile.phone }),
                ...(profile.bio !== undefined && { bio: profile.bio }),
                ...(profile.avatar !== undefined && { avatar: profile.avatar }),
                ...(profile.country !== undefined && { country: profile.country }),
              },
            },
          },
        }),
      },
      select: adminSelect,
    });
    auditLog(req, "ADMIN_UPDATED", `${admin.email}${role ? ` role=${role}` : ""}`);
    return successResponse(res, admin, "Admin updated successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update admin");
  }
};

/**
 * Delete admin (ADMIN role only; never yourself, never the last ADMIN)
 */
export const deleteAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    if (id === req.adminId) return forbiddenResponse(res, "You cannot delete your own account");

    const existing = await prisma.admin.findUnique({ where: { id } });
    if (!existing) return notFoundResponse(res, "Admin not found");
    if (existing.role === "ADMIN" && (await isLastSuperAdmin(id)))
      return forbiddenResponse(res, "Cannot delete the last ADMIN");

    await prisma.admin.delete({ where: { id } });
    auditLog(req, "ADMIN_DELETED", existing.email);
    return successResponse(res, null, "Admin deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete admin");
  }
};

/**
 * Change own password (any admin)
 */
export const changeAdminPassword = async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body || {};
    const errors = [];
    if (!oldPassword) errors.push({ field: "oldPassword", message: "Old password is required" });
    const pwErr = passwordError(newPassword);
    if (pwErr) errors.push({ field: "newPassword", message: pwErr });
    if (errors.length) return validationErrorResponse(res, errors);

    const admin = await prisma.admin.findUnique({ where: { id: req.adminId } });
    if (!admin) return notFoundResponse(res, "Admin not found");
    if (!(await comparePassword(oldPassword, admin.password)))
      return unauthorizedResponse(res, "Old password is incorrect");

    await prisma.admin.update({
      where: { id: req.adminId },
      data: { password: await hashPassword(newPassword) },
    });
    auditLog(req, "ADMIN_PASSWORD_CHANGED");
    return successResponse(res, null, "Password changed successfully");
  } catch (err) {
    console.error("ChangeAdminPassword Error:", err);
    return errorResponse(res, "Failed to change password");
  }
};
