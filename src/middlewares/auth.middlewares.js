import jwt from "jsonwebtoken";
import prisma from "../prisma/client.js";
import env from "../config/env.js";

const ACTIVE_TOUCH_MS = 10 * 60 * 1000;

const unauthorized = (res, message = "Unauthorized") =>
  res.status(401).json({ success: false, message });
const forbidden = (res, message = "Forbidden") =>
  res.status(403).json({ success: false, message });

/** Admin role groups used across routes. */
export const ROLES = {
  ANY: [], // any authenticated admin
  SUPER: ["ADMIN"],
  CONTENT: ["ADMIN", "EDITOR"],
  SUPPORT: ["ADMIN", "SUPPORT"],
  STAFF: ["ADMIN", "EDITOR", "SUPPORT"],
};

const readToken = (req) => {
  const header = req.headers["authorization"];
  if (!header || !header.startsWith("Bearer ")) return null;
  return header.slice(7).trim() || null;
};

const verify = (token) => {
  if (!env.JWT_SECRET) throw new Error("JWT_SECRET is not configured");
  return jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
};

const loadUser = async (decoded, res, req) => {
  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    omit: { password: true },
  });
  if (!user) {
    unauthorized(res, "Invalid user");
    return false;
  }
  if (user.status !== "ACTIVE") {
    forbidden(res, "This account has been suspended");
    return false;
  }
  if ((decoded.tv ?? 0) !== user.tokenVersion) {
    unauthorized(res, "Session expired, please log in again");
    return false;
  }
  req.user = user;
  req.userId = user.id;

  if (!user.lastActiveAt || Date.now() - new Date(user.lastActiveAt).getTime() > ACTIVE_TOUCH_MS) {
    prisma.user
      .update({ where: { id: user.id }, data: { lastActiveAt: new Date() } })
      .catch(() => {});
  }
  return true;
};

const loadAdmin = async (decoded, res, req) => {
  const admin = await prisma.admin.findUnique({
    where: { id: decoded.adminId },
    omit: { password: true },
  });
  if (!admin) {
    unauthorized(res, "Invalid admin");
    return false;
  }
  req.admin = admin;
  req.adminId = admin.id;
  return true;
};

/**
 * Core factory.
 *  allowUser  — accept end-user tokens (sets req.user / req.userId)
 *  allowAdmin — accept admin tokens (sets req.admin / req.adminId)
 *  roles      — optional admin roles; empty = any admin
 */
const build = ({ allowUser, allowAdmin, roles = [] }) => {
  const middleware = async (req, res, next) => {
    try {
      const token = readToken(req);
      if (!token) return unauthorized(res, "No token provided");

      let decoded;
      try {
        decoded = verify(token);
      } catch (err) {
        if (["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(err.name)) {
          return unauthorized(res, err.name === "TokenExpiredError" ? "Token expired" : "Invalid token");
        }
        throw err;
      }

      if (decoded.userId) {
        if (!allowUser) return forbidden(res, "User tokens cannot access this resource");
        if (!(await loadUser(decoded, res, req))) return;
      } else if (decoded.adminId) {
        if (!allowAdmin) return forbidden(res, "Admin tokens cannot access this resource");
        if (!(await loadAdmin(decoded, res, req))) return;
        if (roles.length && !roles.includes(req.admin.role))
          return forbidden(res, "Insufficient permissions");
      } else {
        return unauthorized(res, "Invalid token payload");
      }
      return next();
    } catch (err) {
      console.error("Auth error:", err);
      return res.status(500).json({ success: false, message: "Authentication failed" });
    }
  };
  // Marker used by the route-protection audit test
  // Introspection markers (documentation tooling)
  middleware.authKind = allowUser && allowAdmin ? "any" : allowAdmin ? "admin" : "user";
  middleware.roles = roles;
  return middleware;
};

/** Accepts either a user or an admin token (no role check). Prefer the stricter ones below. */
export const authenticate = build({ allowUser: true, allowAdmin: true });
/** End-user only. */
export const authenticateUser = build({ allowUser: true, allowAdmin: false });
/** Admin only; pass roles (see ROLES) to restrict further. */
export const authenticateAdmin = (roles = ROLES.ANY) =>
  build({ allowUser: false, allowAdmin: true, roles });

/**
 * Optional auth for public endpoints that personalise when a valid user token is sent.
 * Invalid/missing tokens simply continue anonymously.
 */
export const optionalUser = async (req, _res, next) => {
  try {
    const token = readToken(req);
    if (!token) return next();
    const decoded = verify(token);
    if (!decoded.userId) return next();
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      omit: { password: true },
    });
    if (user && user.status === "ACTIVE" && (decoded.tv ?? 0) === user.tokenVersion) {
      req.user = user;
      req.userId = user.id;
    }
  } catch {
    /* anonymous */
  }
  next();
};
