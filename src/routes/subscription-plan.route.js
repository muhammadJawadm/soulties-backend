import express from "express";
import {
  createSubscriptionPlan,
  getAllSubscriptionPlans,
  getSubscriptionPlanById,
  updateSubscriptionPlan,
  deleteSubscriptionPlan,
} from "../controllers/subscription-plan.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public
router.get("/", getAllSubscriptionPlans);
router.get("/:id", getSubscriptionPlanById);

// Protected (admin only in future)
router.post("/", authenticate, createSubscriptionPlan);
router.patch("/:id", authenticate, updateSubscriptionPlan);
router.delete("/:id", authenticate, deleteSubscriptionPlan);

export default router;
