import express from "express";
import {
  createCheckoutSession,
  getCurrentSubscription,
  cancelSubscription,
  getAllSubscriptions,
} from "../controllers/subscription.controller.js";
import { authenticateUser, authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

// NOTE: POST /subscription/webhook is mounted directly in app.js with a raw body parser,
// before express.json(), because Stripe signature verification needs the untouched bytes.
const router = express.Router();

router.get("/all", authenticateAdmin(ROLES.STAFF), getAllSubscriptions);
router.post("/checkout", authenticateUser, createCheckoutSession);
router.get("/current", authenticateUser, getCurrentSubscription);
router.patch("/cancel", authenticateUser, cancelSubscription);

export default router;
