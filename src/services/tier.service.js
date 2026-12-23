import prisma from "../prisma/client.js";
import { TIERS, tierKeyForPlan } from "../config/tiers.config.js";

/** True when a subscription row currently grants access. */
export const isSubscriptionActive = (sub, now = new Date()) => {
  if (!sub) return false;
  if (sub.planStatus !== "ACTIVE") return false;
  return !sub.expirationDate || new Date(sub.expirationDate) > now;
};

export const tierKeyForSubscription = (sub) =>
  isSubscriptionActive(sub) ? tierKeyForPlan(sub.plan) : "FREE";

/** Resolves the tier definition for a user id. */
export const getUserTier = async (userId) => {
  const sub = await prisma.subscription.findUnique({
    where: { userId },
    select: { planStatus: true, expirationDate: true, plan: { select: { name: true, features: true } } },
  });
  const key = tierKeyForSubscription(sub);
  return TIERS[key];
};
