import prisma from "../prisma/client.js";
import env from "../config/env.js";
import { generateOtp, safeEqual } from "../utils/crypto.util.js";
import { hashOtp } from "../utils/crypto.otp.js";
import { sendVerificationEmail, sendPasswordResetEmail, sendOtpEmail } from "../utils/mailer.util.js";

export const OTP_PURPOSE = {
  EMAIL_VERIFICATION: "EMAIL_VERIFICATION",
  PASSWORD_RESET: "PASSWORD_RESET",
};

const RESEND_COOLDOWN_MS = 60 * 1000;

/**
 * Creates (or replaces) the code for user+purpose.
 * Returns the plain code, or null when requested again within the cooldown window.
 */
export const issueOtp = async (userId, purpose) => {
  const existing = await prisma.otpVerification.findUnique({
    where: { userId_purpose: { userId, purpose } },
  });
  if (existing && !existing.isUsed && Date.now() - existing.createdAt.getTime() < RESEND_COOLDOWN_MS) {
    return null;
  }
  const code = generateOtp();
  const data = {
    code: hashOtp(userId, purpose, code),
    expiresAt: new Date(Date.now() + env.OTP_EXPIRES_IN_MINUTES * 60 * 1000),
    isUsed: false,
    attempts: 0,
    createdAt: new Date(),
  };
  await prisma.otpVerification.upsert({
    where: { userId_purpose: { userId, purpose } },
    update: data,
    create: { ...data, userId, purpose },
  });
  return code;
};

/**
 * Checks a submitted code. Wrong guesses are counted; after OTP_MAX_ATTEMPTS the code is burned.
 * On success the code is consumed.
 */
export const verifyOtp = async (userId, purpose, code) => {
  const otp = await prisma.otpVerification.findUnique({
    where: { userId_purpose: { userId, purpose } },
  });
  if (!otp || otp.isUsed || otp.expiresAt < new Date() || otp.attempts >= env.OTP_MAX_ATTEMPTS) {
    return { ok: false };
  }
  const matches = safeEqual(otp.code, hashOtp(userId, purpose, String(code ?? "").trim()));
  if (!matches) {
    await prisma.otpVerification.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    return { ok: false };
  }
  // Consume atomically so one code cannot be redeemed twice by concurrent requests
  const consumed = await prisma.otpVerification.updateMany({
    where: { id: otp.id, isUsed: false },
    data: { isUsed: true },
  });
  return { ok: consumed.count === 1 };
};

/** Issue + email the code. Delivery errors are logged, never leaked to the caller. */
export const sendOtp = async ({ userId, purpose, to }) => {
  const code = await issueOtp(userId, purpose);
  if (!code) return { sent: false, reason: "cooldown" };
  try {
    if (purpose === OTP_PURPOSE.PASSWORD_RESET) await sendPasswordResetEmail(to, code);
    else if (purpose === OTP_PURPOSE.EMAIL_VERIFICATION) await sendVerificationEmail(to, code);
    else await sendOtpEmail(to, code);
    return { sent: true };
  } catch (err) {
    console.error(`[otp] delivery failed (${purpose}):`, err.message);
    return { sent: false, reason: "delivery" };
  }
};
