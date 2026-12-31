import { hashPassword, comparePassword, DUMMY_HASH } from "../utils/password.util.js";
import { AdminRole } from "@prisma/client";
import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import {
  createAdminAccessToken,
  createAdminRefreshToken,
  verifyAdminRefreshToken,
} from "../utils/token.util.js";
import { isEmail, normalizeEmail, passwordError, isNonEmptyString } from "../utils/validators.util.js";
import { auditLog } from "../utils/audit.util.js";

const publicAdmin = (a) => ({ id: a.id, fullName: a.fullName, email: a.email, role: a.role });

/**
 * Admin login
 */
export const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const errors = [];
    if (!isNonEmptyString(email, 254)) errors.push({ field: "email", message: "Email is required" });
    if (!isNonEmptyString(password, 128)) errors.push({ field: "password", message: "Password is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const admin = await prisma.admin.findFirst({
      where: { email: { equals: normalizeEmail(email), mode: "insensitive" } },
    });
    const valid = await comparePassword(password, admin?.password || DUMMY_HASH);
    if (!admin || !valid) return unauthorizedResponse(res, "Invalid credentials");

    req.adminId = admin.id;
    auditLog(req, "ADMIN_LOGIN");

    return successResponse(
      res,
      {
        accessToken: createAdminAccessToken(admin),
        refreshToken: createAdminRefreshToken(admin),
        admin: publicAdmin(admin),
      },
      "Login successful"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Login failed");
  }
};

/**
 * Refresh admin token
 */
export const refreshAdminToken = async (req, res) => {
  try {
    const { refreshToken } = req.body || {};
    if (!refreshToken) return unauthorizedResponse(res, "Refresh token is required");

    let decoded;
    try {
      decoded = verifyAdminRefreshToken(refreshToken);
    } catch {
      return unauthorizedResponse(res, "Invalid refresh token");
    }
    const admin = await prisma.admin.findUnique({ where: { id: decoded.adminId } });
    if (!admin) return unauthorizedResponse(res, "Invalid refresh token");

    return successResponse(res, { accessToken: createAdminAccessToken(admin) }, "Token refreshed successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to refresh token");
  }
};

/**
 * Admin logout (stateless tokens — the client discards them)
 */
export const adminLogout = async (_req, res) => successResponse(res, null, "Logged out successfully");

/**
 * Admin registration.
 * Only reachable (see route) when there is no admin yet (first-run bootstrap)
 * or when called by a signed-in ADMIN. The role of the very first admin is always ADMIN.
 */
export const adminRegister = async (req, res) => {
  try {
    const { fullName, email, password, role } = req.body || {};
    const errors = [];
    if (!isNonEmptyString(fullName, 100)) errors.push({ field: "fullName", message: "Full name is required" });
    if (!isEmail(email)) errors.push({ field: "email", message: "A valid email is required" });
    const pwErr = passwordError(password);
    if (pwErr) errors.push({ field: "password", message: pwErr });
    if (role !== undefined && !Object.values(AdminRole).includes(role))
      errors.push({ field: "role", message: `Role must be one of: ${Object.values(AdminRole).join(", ")}` });
    if (errors.length) return validationErrorResponse(res, errors);

    const normalized = normalizeEmail(email);
    if (await prisma.admin.findFirst({ where: { email: { equals: normalized, mode: "insensitive" } }, select: { id: true } }))
      return errorResponse(res, "Admin already exists", 400);

    const bootstrap = (await prisma.admin.count()) === 0;
    const admin = await prisma.admin.create({
      data: {
        fullName: fullName.trim(),
        email: normalized,
        password: await hashPassword(password),
        role: bootstrap ? "ADMIN" : role || "EDITOR",
        createdBy: req.adminId || null,
        profile: { create: {} },
      },
      include: { profile: true },
    });
    auditLog(req, "ADMIN_CREATED", `${admin.email} (${admin.role})${bootstrap ? " [bootstrap]" : ""}`);

    const { password: _pw, ...safeAdmin } = admin;
    return successResponse(res, safeAdmin, "Admin registered successfully", 201);
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Registration failed");
  }
};

/**
 * Get current admin
 */
export const getCurrentAdmin = async (req, res) => {
  try {
    const admin = await prisma.admin.findUnique({
      where: { id: req.adminId },
      include: { profile: true },
      omit: { password: true },
    });
    if (!admin) return unauthorizedResponse(res, "Admin not found");
    return successResponse(res, admin, "Current admin fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch current admin");
  }
};
