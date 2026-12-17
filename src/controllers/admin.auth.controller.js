import prisma from "../prisma/client.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
  successResponse,
  errorResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

const JWT_SECRET = process.env.JWT_SECRET || "supersecret";
const JWT_EXPIRES = process.env.JWT_EXPIRES || "24h";
const REFRESH_SECRET = process.env.REFRESH_SECRET || "refreshsecret";
const REFRESH_TOKEN_EXPIRES_DAYS =
  process.env.REFRESH_TOKEN_EXPIRES_DAYS || "7d";

/**
 * Admin login
 */
export const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const errors = [];
    if (!email) errors.push({ field: "email", message: "Email is required" });
    if (!password)
      errors.push({ field: "password", message: "Password is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const admin = await prisma.admin.findUnique({ where: { email } });
    if (!admin) return unauthorizedResponse(res, "Invalid credentials");

    const valid = await bcrypt.compare(password, admin.password);
    if (!valid) return unauthorizedResponse(res, "Invalid credentials");

    const accessToken = jwt.sign(
      { adminId: admin.id, role: "ADMIN" },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES }
    );

    const refreshToken = jwt.sign({ adminId: admin.id }, REFRESH_SECRET, {
      expiresIn: REFRESH_TOKEN_EXPIRES_DAYS,
    });

    return successResponse(
      res,
      { accessToken, refreshToken },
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
    if (!refreshToken)
      return unauthorizedResponse(res, "Refresh token is required");

    jwt.verify(refreshToken, REFRESH_SECRET, (err, decoded) => {
      if (err) return unauthorizedResponse(res, "Invalid refresh token");

      const accessToken = jwt.sign({ adminId: decoded.adminId }, JWT_SECRET, {
        expiresIn: JWT_EXPIRES,
      });

      return successResponse(
        res,
        { accessToken },
        "Token refreshed successfully"
      );
    });
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to refresh token");
  }
};

/**
 * Admin logout
 * Client should remove access & refresh tokens
 */
export const adminLogout = async (_req, res) => {
  try {
    return successResponse(res, null, "Logged out successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Logout failed");
  }
};

/**
 * Admin registration
 */
export const adminRegister = async (req, res) => {
  try {
    const { fullName, email, password, role } = req.body || {};
    const errors = [];
    if (!fullName) errors.push({ field: "fullName", message: "Full name is required" });
    if (!email) errors.push({ field: "email", message: "Email is required" });
    if (!password)
      errors.push({ field: "password", message: "Password is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    const existingAdmin = await prisma.admin.findUnique({ where: { email } });
    if (existingAdmin) return errorResponse(res, "Admin already exists", 400);

    const hashedPassword = await bcrypt.hash(password, 10);

    const admin = await prisma.admin.create({
      data: {
        fullName,
        email,
        password: hashedPassword,
        role: role || "ADMIN",
        profile: {
          create: {} // Create an empty profile by default
        }
      },
      include: {
        profile: true
      }
    });

    // Exclude password
    const { password: _, ...safeAdmin } = admin;

    return successResponse(
      res,
      safeAdmin,
      "Admin registered successfully",
      201
    );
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
    const adminId = req.adminId;
    if (!adminId) return unauthorizedResponse(res, "Not authenticated");

    // Fetch admin with profile
    const admin = await prisma.admin.findUnique({
      where: { id: adminId },
      include: {
        profile: true,
      },
    });

    if (!admin) return unauthorizedResponse(res, "Admin not found");

    // Exclude password
    const { password, ...safeAdmin } = admin;

    return successResponse(
      res,
      safeAdmin,
      "Current admin fetched successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch current admin");
  }
};
