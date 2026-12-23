import express from "express";
import {
  getAllSubscriptionPlans,
  getSubscriptionPlanById,
  createSubscriptionPlan,
  updateSubscriptionPlan,
  deleteSubscriptionPlan,
  syncPlanWithStripe,
} from "../controllers/subscription-plan.controller.js";
import { authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public pricing
router.get("/", getAllSubscriptionPlans);
router.get("/:id", getSubscriptionPlanById);

// Pricing changes are ADMIN only (they create Stripe products/prices)
router.post("/", authenticateAdmin(ROLES.SUPER), createSubscriptionPlan);
router.post("/:id/sync-stripe", authenticateAdmin(ROLES.SUPER), syncPlanWithStripe);
router.patch("/:id", authenticateAdmin(ROLES.SUPER), updateSubscriptionPlan);
router.delete("/:id", authenticateAdmin(ROLES.SUPER), deleteSubscriptionPlan);

export default router;
