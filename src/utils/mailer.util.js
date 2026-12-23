import nodemailer from "nodemailer";
import env from "../config/env.js";

let transporter;
const getTransporter = () => {
  if (transporter) return transporter;
  if (!env.EMAIL_HOST) return null;
  transporter = nodemailer.createTransport({
    host: env.EMAIL_HOST,
    port: env.EMAIL_PORT,
    secure: env.EMAIL_SECURE || env.EMAIL_PORT === 465,
    auth: env.EMAIL_USER ? { user: env.EMAIL_USER, pass: env.EMAIL_PASSWORD } : undefined,
  });
  return transporter;
};

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Sends an email. Throws on failure (callers decide whether that is fatal). */
export const sendEmail = async (to, subject, html) => {
  const t = getTransporter();
  if (!t) {
    if (env.isProduction) throw new Error("Email is not configured");
    console.warn(`[mailer] Email not configured; skipped "${subject}" to ${to}`);
    return;
  }
  try {
    await t.sendMail({
      from: `"${env.APP_NAME}" <${env.EMAIL_FROM || env.EMAIL_USER}>`,
      to,
      subject,
      html,
    });
  } catch (err) {
    console.error("Email sending failed:", err.message);
    throw new Error("Failed to send email");
  }
};

const otpEmail = (title, intro, otp, outro = "") => `
  <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto">
    <h2>${escapeHtml(title)}</h2>
    <p>${escapeHtml(intro)}</p>
    <p style="font-size:28px;letter-spacing:6px;font-weight:bold">${escapeHtml(otp)}</p>
    <p>This code expires in ${env.OTP_EXPIRES_IN_MINUTES} minutes. ${escapeHtml(outro)}</p>
  </div>`;

export const sendVerificationEmail = (to, otp) =>
  sendEmail(
    to,
    "Verify your email",
    otpEmail("Email verification", "Use this code to verify your email address:", otp)
  );

export const sendOtpEmail = (to, otp) =>
  sendEmail(to, "Your verification code", otpEmail("Your code", "Use this code to continue:", otp));

export const sendPasswordResetEmail = (to, otp) =>
  sendEmail(
    to,
    "Reset your password",
    otpEmail(
      "Password reset",
      "Use this code to reset your password:",
      otp,
      "If you did not request this, you can ignore this email."
    )
  );
