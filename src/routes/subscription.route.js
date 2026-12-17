import express from "express";
import {
  createCheckoutSession,
  stripeWebhook,
  getCurrentSubscription,
  cancelSubscription,
  getAllSubscriptions,
} from "../controllers/subscription.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Admin route to get all subscriptions
router.get("/all", authenticate, getAllSubscriptions);

// Protected
router.post("/checkout", authenticate, createCheckoutSession);
router.get("/current", authenticate, getCurrentSubscription);
router.patch("/cancel", authenticate, cancelSubscription);

// Stripe webhook
router.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhook
);

export default router;
