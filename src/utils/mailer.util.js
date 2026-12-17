import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

/**
 * Send Email
 */
export const sendEmail = async (to, subject, html) => {
  try {
    await transporter.sendMail({
      from: `"${process.env.APP_NAME || "MyApp"}" <${process.env.SMTP_FROM}>`,
      to,
      subject,
      html,
    });
    console.log("Email Sent", html, to);
  } catch (err) {
    console.error("Email sending failed:", err);
    throw new Error("Failed to send email");
  }
};

/**
 * Send Verification Email (OTP based)
 */
export const sendVerificationEmail = async (to, otp) => {
  const html = `
    <h2>Email Verification</h2>
    <p>Thank you for registering! Use the OTP below to verify your email:</p>
    <h3>${otp}</h3>
    <p>This code will expire in 5 minutes.</p>
  `;
  console.log("Email Sent", html);
  return sendEmail(to, "Verify Your Email", html);
};

/**
 * Send OTP Email (for login/2FA/etc.)
 */
export const sendOtpEmail = async (to, otp) => {
  const html = `
    <h2>Your OTP Code</h2>
    <p>Use the following OTP to continue:</p>
    <h3>${otp}</h3>
    <p>This code will expire in 5 minutes.</p>
  `;
  return sendEmail(to, "Your OTP Code", html);
};

/**
 * Send Password Reset Email (OTP based)
 */
export const sendPasswordResetEmail = async (to, otp) => {
  const html = `
    <h2>Password Reset</h2>
    <p>You requested to reset your password. Use the OTP below to proceed:</p>
    <h3>${otp}</h3>
    <p>This code will expire in 5 minutes. If you did not request this, please ignore this email.</p>
  `;
  console.log("Email Sent", html);
  return sendEmail(to, "Reset Your Password", html);
};
