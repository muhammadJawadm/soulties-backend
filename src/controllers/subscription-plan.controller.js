import prisma from "../prisma/client.js";
import Stripe from "stripe";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Safe select for SubscriptionPlan
const subscriptionPlanSelect = {
  id: true,
  name: true,
  description: true,
  price: true,
  duration: true,
  stripeProductId: true,
  stripePriceId: true,
  features: true,
  createdAt: true,
  updatedAt: true,
};

/**
 * Create subscription plan (sync with Stripe)
 */
export const createSubscriptionPlan = async (req, res) => {
  try {
    const { name, description, price, duration, features } = req.body;
    const errors = [];
    if (!name) errors.push({ field: "name", message: "Name is required" });
    if (!price) errors.push({ field: "price", message: "Price is required" });
    if (errors.length) return validationErrorResponse(res, errors);

    // Create in Stripe
    const stripeProduct = await stripe.products.create({ name, description });
    const stripePrice = await stripe.prices.create({
      unit_amount: Math.round(price * 100),
      currency: "usd",
      recurring: {
        interval: "month",
        interval_count: parseInt(duration) || 1,
      },
      product: stripeProduct.id,
    });

    // Save in DB
    const plan = await prisma.subscriptionPlan.create({
      data: {
        name,
        description,
        price: String(price),
        duration,
        features,
        stripeProductId: stripeProduct.id,
        stripePriceId: stripePrice.id,
      },
      select: subscriptionPlanSelect,
    });

    return successResponse(res, plan, "Subscription plan created successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to create subscription plan");
  }
};

/**
 * Get all subscription plans
 */
export const getAllSubscriptionPlans = async (_req, res) => {
  try {
    const plans = await prisma.subscriptionPlan.findMany({
      select: subscriptionPlanSelect,
      orderBy: { createdAt: "desc" },
    });
    return successResponse(res, plans, "Plans fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch subscription plans");
  }
};

/**
 * Get subscription plan by ID
 */
export const getSubscriptionPlanById = async (req, res) => {
  try {
    const { id } = req.params;
    const plan = await prisma.subscriptionPlan.findUnique({
      where: { id },
      select: subscriptionPlanSelect,
    });
    if (!plan) return notFoundResponse(res, "Subscription plan not found");
    return successResponse(res, plan, "Plan fetched successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch subscription plan");
  }
};

/**
 * Update subscription plan (sync with Stripe)
 */
export const updateSubscriptionPlan = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, price, features } = req.body;

    const plan = await prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!plan) return notFoundResponse(res, "Subscription plan not found");

    // Update Stripe product
    await stripe.products.update(plan.stripeProductId, {
      name: name || plan.name,
      description: description || plan.description,
    });

    // If price changed, create a new Stripe price
    let stripePriceId = plan.stripePriceId;
    if (price && price !== plan.price) {
      const newPrice = await stripe.prices.create({
        unit_amount: Math.round(price * 100),
        currency: "usd",
        recurring: { interval: "month" },
        product: plan.stripeProductId,
      });
      stripePriceId = newPrice.id;
    }

    const updated = await prisma.subscriptionPlan.update({
      where: { id },
      data: { name, description, price, features, stripePriceId },
      select: subscriptionPlanSelect,
    });

    return successResponse(
      res,
      updated,
      "Subscription plan updated successfully",
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update subscription plan");
  }
};

/**
 * Delete subscription plan (sync with Stripe)
 */
export const deleteSubscriptionPlan = async (req, res) => {
  try {
    const { id } = req.params;
    const plan = await prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!plan) return notFoundResponse(res, "Subscription plan not found");

    // Archive product in Stripe
    await stripe.products.update(plan.stripeProductId, { active: false });

    await prisma.subscriptionPlan.delete({ where: { id } });

    return successResponse(res, null, "Subscription plan deleted successfully");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete subscription plan");
  }
};
