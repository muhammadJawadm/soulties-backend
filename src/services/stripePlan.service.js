import prisma from "../prisma/client.js";
import { getStripe } from "../utils/stripe.util.js";

export class PlanSyncError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.status = status;
  }
}

/**
 * Makes sure a plan has a Stripe product + monthly price (checkout fails without `stripePriceId`).
 * Safe to call repeatedly: an existing product is reused and nothing is created twice.
 * Returns the (possibly updated) plan row.
 */
export const ensureStripeForPlan = async (plan) => {
  if (plan.stripeProductId && plan.stripePriceId) return plan;

  const stripe = getStripe();
  if (!stripe) throw new PlanSyncError("Stripe is not configured (STRIPE_SECRET_KEY missing)", 503);

  const amount = Math.round(parseFloat(plan.price) * 100);
  if (!Number.isFinite(amount) || amount <= 0) throw new PlanSyncError("Plan needs a valid price", 400);

  let productId = plan.stripeProductId;
  if (!productId) {
    const product = await stripe.products.create({ name: plan.name, description: plan.description || undefined });
    productId = product.id;
    // save immediately so a failure on the next call cannot create a second product
    await prisma.subscriptionPlan.update({ where: { id: plan.id }, data: { stripeProductId: productId } });
  }

  const price = await stripe.prices.create({
    unit_amount: amount,
    currency: "usd",
    recurring: { interval: "month", interval_count: parseInt(plan.duration, 10) || 1 },
    product: productId,
  });
  return prisma.subscriptionPlan.update({
    where: { id: plan.id },
    data: { stripeProductId: productId, stripePriceId: price.id },
  });
};
