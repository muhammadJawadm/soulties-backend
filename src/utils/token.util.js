import jwt from "jsonwebtoken";
import prisma from "../prisma/client.js";
import env from "../config/env.js";
import { randomToken, sha256 } from "./crypto.util.js";

const MAX_SESSIONS = 10;

/** Short-lived access token for end users. `tv` invalidates tokens after password change/logout-all. */
export const createAccessToken = (payload) =>
  jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
    algorithm: "HS256",
  });

export const createUserAccessToken = (user) =>
  createAccessToken({ userId: user.id, tv: user.tokenVersion ?? 0 });

export const createRefreshTokenString = () => randomToken(48);

export const refreshExpiryDate = () =>
  new Date(Date.now() + env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

/**
 * Creates a new refresh-token session. The raw token is returned to the client;
 * only its SHA-256 hash is stored. A user can be signed in on several devices.
 */
export const createRefreshSession = async (userId, userAgent = null) => {
  const raw = createRefreshTokenString();
  await prisma.userToken.create({
    data: {
      token: sha256(raw),
      type: "REFRESH",
      expiresAt: refreshExpiryDate(),
      isValid: true,
      userId,
      userAgent: userAgent ? String(userAgent).slice(0, 255) : null,
    },
  });

  // Keep the session table bounded: drop expired/invalid, then oldest beyond MAX_SESSIONS
  const sessions = await prisma.userToken.findMany({
    where: { userId, type: "REFRESH" },
    orderBy: { createdAt: "desc" },
    select: { id: true, isValid: true, expiresAt: true },
  });
  const stale = sessions
    .filter((s, i) => !s.isValid || s.expiresAt < new Date() || i >= MAX_SESSIONS)
    .map((s) => s.id);
  if (stale.length) await prisma.userToken.deleteMany({ where: { id: { in: stale } } });
  return raw;
};

/** Issues access + refresh token for a user row. */
export const issueUserSession = async (user, req) => {
  const accessToken = createUserAccessToken(user);
  const refreshToken = await createRefreshSession(user.id, req?.headers?.["user-agent"]);
  return { accessToken, refreshToken };
};

export const findRefreshSession = (rawToken) =>
  prisma.userToken.findUnique({ where: { token: sha256(rawToken) } });

/** Rotates a session in place (old raw token stops working immediately). */
export const rotateRefreshSession = async (sessionId) => {
  const raw = createRefreshTokenString();
  await prisma.userToken.update({
    where: { id: sessionId },
    data: { token: sha256(raw), expiresAt: refreshExpiryDate(), isValid: true },
  });
  return raw;
};

// ---------------------------------------------------------------------------
// Admin tokens (stateless JWT pair, role always read from the DB at request time)
// ---------------------------------------------------------------------------
export const createAdminAccessToken = (admin) =>
  jwt.sign({ adminId: admin.id }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
    algorithm: "HS256",
  });

export const createAdminRefreshToken = (admin) =>
  jwt.sign({ adminId: admin.id, kind: "admin-refresh" }, env.REFRESH_SECRET, {
    expiresIn: env.ADMIN_REFRESH_EXPIRES,
    algorithm: "HS256",
  });

export const verifyAdminRefreshToken = (token) => {
  const decoded = jwt.verify(token, env.REFRESH_SECRET, { algorithms: ["HS256"] });
  if (decoded.kind !== "admin-refresh" || !decoded.adminId) throw new Error("Invalid refresh token");
  return decoded;
};
