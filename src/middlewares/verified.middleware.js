/**
 * Interaction (signals, chat, connecting) requires a verified email.
 * Use AFTER authenticateUser().
 */
export const requireVerified = (req, res, next) => {
  if (req.user?.isVerified) return next();
  return res.status(403).json({
    success: false,
    message: "Please verify your email to interact with other members",
    data: { requiresVerification: true },
  });
};
