import express from "express";
import {
  login,
  logout,
  refreshToken,
  register,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  socialLogin,
  verifyAccount,
  verifyOtp,
  completeOnboarding,
  checkEmailUnique,
  checkPhoneUnique,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public
router.post("/register", register);
router.post("/check-email", checkEmailUnique);
router.post("/check-phone", checkPhoneUnique);
router.post("/login", login);
router.post("/social-login", socialLogin);
router.post("/refresh", refreshToken);
router.post("/logout", logout);

router.post("/password/request", requestPasswordReset);
router.post("/password/reset", resetPassword);

router.post("/verify", verifyAccount);
router.post("/verify/resend", resendVerification);
router.post("/otp/verify", verifyOtp);
router.post("/complete-onboarding", authenticate, completeOnboarding);

export default router;
