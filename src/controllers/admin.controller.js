import prisma from "../prisma/client.js";
import bcrypt from "bcryptjs";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

/**
 * Get all admins (protected, only super admins)
 */
export const getAllAdmins = async (_req, res) => {
  try {
    const admins = await prisma.admin.findMany({
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        profile: {
          select: {
            bio: true,
            avatar: true,
            phone: true,
            country: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return successResponse(res, admins, "Admins fetched successfully");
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
    const auth = req.user;
    const admin = await prisma.admin.findUnique({
      where: { id: auth.adminId },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        profile: {
          select: {
            bio: true,
            avatar: true,
            phone: true,
            address: true,
            country: true,
          },
        },
      },
    });

    if (!admin) return notFoundResponse(res, "Admin not found");
    return successResponse(res, admin, "Profile fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch profile");
  }
};

/**
 * Create new admin (protected, only super admin can do this)
 */
export const createAdmin = async (req, res) => {
  try {
    const { fullName, email, password, role, phone } = req.body || {};
    const errors = [];
    if (!fullName)
      errors.push({ field: "fullName", message: "Full name is required" });
    if (!email) errors.push({ field: "email", message: "Email is required" });
    if (!password)
      errors.push({ field: "password", message: "Password is required" });
    if (!role) errors.push({ field: "role", message: "Role is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const hashed = await bcrypt.hash(password, 10);

    const admin = await prisma.admin.create({
      data: {
        fullName,
        email,
        password: hashed,
        role,
        ...(phone && {
          profile: {
            create: { phone },
          },
        }),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        createdAt: true,
        profile: {
          select: {
            bio: true,
            avatar: true,
            phone: true,
            country: true,
          },
        },
      },
    });

    return successResponse(res, admin, "Admin created successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to create admin");
  }
};

/**
 * Update admin (protected)
 */
export const updateAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { fullName, email, role, profile } = req.body || {};

    const existing = await prisma.admin.findUnique({ where: { id } });
    if (!existing) return notFoundResponse(res, "Admin not found");

    const admin = await prisma.admin.update({
      where: { id },
      data: {
        ...(fullName && { fullName }),
        ...(email && { email }),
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
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        updatedAt: true,
        profile: {
          select: {
            bio: true,
            avatar: true,
            phone: true,
            country: true,
          },
        },
      },
    });

    return successResponse(res, admin, "Admin updated successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update admin");
  }
};

/**
 * Delete admin (protected)
 */
export const deleteAdmin = async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await prisma.admin.findUnique({ where: { id } });
    if (!existing) return notFoundResponse(res, "Admin not found");

    await prisma.admin.delete({ where: { id } });

    return successResponse(res, null, "Admin deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete admin");
  }
};

/**
 * Change admin password (protected)
 */
export const changeAdminPassword = async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body || {};

    // 🔹 Validation
    const errors = [];
    if (!oldPassword)
      errors.push({
        field: "oldPassword",
        message: "Old password is required",
      });
    if (!newPassword)
      errors.push({
        field: "newPassword",
        message: "New password is required",
      });
    if (errors.length) return validationErrorResponse(res, errors);

    // 🔹 Identify admin (set by your `authenticate` middleware)
    const adminId = req.adminId;
    if (!adminId) return unauthorizedResponse(res, "Unauthorized");

    const admin = await prisma.admin.findUnique({ where: { id: adminId } });
    if (!admin) return notFoundResponse(res, "Admin not found");

    // 🔹 Validate old password
    const valid = await bcrypt.compare(oldPassword, admin.password);
    if (!valid) return unauthorizedResponse(res, "Old password is incorrect");

    // 🔹 Hash new password
    const hashed = await bcrypt.hash(newPassword, 10);
    await prisma.admin.update({
      where: { id: adminId },
      data: { password: hashed },
    });

    return successResponse(res, null, "Password changed successfully");
  } catch (err) {
    console.error("ChangeAdminPassword Error:", err);
    return errorResponse(res, "Failed to change password");
  }
};
