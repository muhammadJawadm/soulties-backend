import express from "express";
import {
  login,
  logout,
  logoutAll,
  refreshToken,
  register,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  socialLogin,
  verifyAccount,
  completeOnboarding,
  checkEmailUnique,
  checkPhoneUnique,
} from "../controllers/auth.controller.js";
import { authenticateUser } from "../middlewares/auth.middlewares.js";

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

// Authenticated
router.post("/logout-all", authenticateUser, logoutAll);
router.post("/complete-onboarding", authenticateUser, completeOnboarding);

export default router;
