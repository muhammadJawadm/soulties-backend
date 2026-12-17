import crypto from "crypto";
import jwt from "jsonwebtoken";
import prisma from "../prisma/client.js";

// Envoirment variables
const ACCESS_TOKEN_EXPIRES_IN = process.env.JWT_EXPIRES_IN;
const JWT_SECRET = process.env.JWT_SECRET;

/**
 * Helper to create JWT
 */
export const createAccessToken = (payload) =>
  jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRES_IN });

/**
 * Helper to create refresh token (random string)
 */
export const createRefreshTokenString = () =>
  crypto.randomBytes(48).toString("hex");

/**
 * Helper to persist refresh token in UserToken model
 */
export const upsertRefreshToken = async (userId, tokenString, expiresAt) => {
  return prisma.userToken.upsert({
    where: { userId },
    update: {
      token: tokenString,
      type: "REFRESH",
      expiresAt,
      isValid: true,
    },
    create: {
      token: tokenString,
      type: "REFRESH",
      expiresAt,
      isValid: true,
      userId,
    },
  });
};
