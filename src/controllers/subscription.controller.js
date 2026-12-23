import prisma from "../prisma/client.js";
import env from "../config/env.js";
import { getStripe } from "../utils/stripe.util.js";
import { parsePagination, pageMeta } from "../utils/pagination.util.js";
import { tierKeyForPlan, TIERS } from "../config/tiers.config.js";
import { isSubscriptionActive } from "../services/tier.service.js";
import { notifyUser } from "../services/notify.service.js";

const fail = (res, status, error) => res.status(status).json({ success: false, error, message: error });

/** Stripe moved current_period_end onto subscription items in newer API versions — support both. */
const periodEnd = (sub) => {
  const ts = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  return ts ? new Date(ts * 1000) : null;
};

/**
 * POST /subscription/checkout
 * Body: { planId }
 * Creates a Stripe Checkout session for the signed-in user.
 */
export const createCheckoutSession = async (req, res) => {
  try {
    const stripe = getStripe();
    if (!stripe) return fail(res, 503, "Payments are not configured");

    const { planId } = req.body || {};
    if (!planId || typeof planId !== "string") return fail(res, 400, "planId is required");

    const plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
    if (!plan) return fail(res, 404, "Plan not found");
    if (!plan.stripePriceId) return fail(res, 400, "stripePriceId not set for this plan");

    const base = env.FRONTEND_URL;
    if (!base) return fail(res, 503, "FRONTEND_URL is not configured");

    const user = req.user;
    const existing = await prisma.subscription.findUnique({ where: { userId: user.id } });
    if (isSubscriptionActive(existing) && existing.planId === plan.id && !existing.cancelAtPeriodEnd)
      return fail(res, 409, "You are already subscribed to this plan");

    const session = await stripe.checkout.sessions.create({
      customer_email: user.email,
      client_reference_id: user.id,
      payment_method_types: ["card"],
      line_items: [{ price: plan.stripePriceId, quantity: 1 }],
      mode: "subscription",
      success_url: `${base}/subscription-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/subscription-cancel`,
      metadata: { userId: user.id, planId: plan.id },
      subscription_data: { metadata: { userId: user.id, planId: plan.id } },
    });

    return res.status(200).json({ success: true, message: "Checkout session created", session, url: session.url });
  } catch (err) {
    console.error("[checkout] createCheckoutSession error:", err.message);
    return fail(res, 500, "Failed to create checkout session");
  }
};

/** Maps a Stripe subscription status to ours. Access continues while trialing / in grace (past_due). */
const mapStatus = (stripeStatus) => {
  if (["active", "trialing", "past_due"].includes(stripeStatus)) return "ACTIVE";
  if (stripeStatus === "canceled") return "CANCELLED";
  return "INACTIVE";
};

const syncFromStripeSubscription = async (userId, planId, stripeSub) => {
  const data = {
    planId,
    planStatus: mapStatus(stripeSub.status),
    expirationDate: periodEnd(stripeSub),
    stripeSubscriptionId: stripeSub.id,
    cancelAtPeriodEnd: Boolean(stripeSub.cancel_at_period_end),
  };
  await prisma.subscription.upsert({ where: { userId }, update: data, create: { userId, ...data } });
};

/**
 * POST /subscription/webhook  (raw body is mounted in app.js BEFORE express.json)
 */
export const stripeWebhook = async (req, res) => {
  const stripe = getStripe();
  if (!stripe || !env.STRIPE_WEBHOOK_SECRET) return res.status(503).send("Webhook not configured");

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers["stripe-signature"], env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error("[webhook] Signature verification failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    const data = event.data.object;
    switch (event.type) {
      case "checkout.session.completed": {
        if (data.mode !== "subscription" || !data.subscription) break;
        const stripeSub = await stripe.subscriptions.retrieve(data.subscription);
        const priceId = stripeSub.items.data[0].price.id;

        // Prefer the metadata we set at checkout; fall back to client_reference_id / email
        const userId =
          data.metadata?.userId ||
          data.client_reference_id ||
          (data.customer_email
            ? (await prisma.user.findFirst({ where: { email: { equals: data.customer_email, mode: "insensitive" } }, select: { id: true } }))?.id
            : null);
        if (!userId) {
          console.error("[webhook] checkout.session.completed: no user could be resolved");
          break;
        }
        const plan =
          (data.metadata?.planId && (await prisma.subscriptionPlan.findUnique({ where: { id: data.metadata.planId } }))) ||
          (await prisma.subscriptionPlan.findFirst({ where: { stripePriceId: priceId } }));
        if (!plan) {
          console.error(`[webhook] No plan for stripePriceId ${priceId}`);
          break;
        }
        await syncFromStripeSubscription(userId, plan.id, stripeSub);
        notifyUser(userId, {
          title: "Welcome to " + plan.name + " ✨",
          message: "Your subscription is active. Enjoy deeper cosmic insights.",
          event: "subscription_active",
        });
        break;
      }

      case "customer.subscription.updated": {
        const sub = await prisma.subscription.findFirst({ where: { stripeSubscriptionId: data.id } });
        if (!sub) break;
        // Plan changes done in the Stripe portal
        const priceId = data.items?.data?.[0]?.price?.id;
        const plan = priceId ? await prisma.subscriptionPlan.findFirst({ where: { stripePriceId: priceId } }) : null;
        await syncFromStripeSubscription(sub.userId, plan?.id ?? sub.planId, data);
        break;
      }

      case "invoice.payment_failed": {
        // Stripe retries and moves the subscription to past_due → unpaid/canceled;
        // the subscription.updated / deleted events are the source of truth. Just tell the user.
        const subId = data.subscription || data.parent?.subscription_details?.subscription;
        const sub = subId ? await prisma.subscription.findFirst({ where: { stripeSubscriptionId: subId } }) : null;
        if (sub)
          notifyUser(sub.userId, {
            title: "Payment failed",
            message: "We could not process your payment. Please update your payment method.",
            event: "payment_failed",
          });
        break;
      }

      case "customer.subscription.deleted": {
        const sub = await prisma.subscription.findFirst({ where: { stripeSubscriptionId: data.id } });
        if (sub) await prisma.subscription.update({ where: { id: sub.id }, data: { planStatus: "CANCELLED", cancelAtPeriodEnd: false } });
        break;
      }

      default:
        break;
    }
  } catch (err) {
    // Return 500 so Stripe retries transient failures
    console.error(`[webhook] Failed handling ${event.type}:`, err.message);
    return res.status(500).json({ received: false });
  }
  return res.status(200).json({ received: true });
};

/**
 * GET /subscription/current
 */
export const getCurrentSubscription = async (req, res) => {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { userId: req.userId },
      select: {
        id: true,
        planStatus: true,
        expirationDate: true,
        stripeSubscriptionId: true,
        cancelAtPeriodEnd: true,
        plan: { select: { id: true, name: true, price: true, features: true } },
      },
    });
    if (!isSubscriptionActive(subscription)) return fail(res, 404, "No active subscription found");
    const tier = TIERS[tierKeyForPlan(subscription.plan)];
    return res.status(200).json({ success: true, subscription, tier: tier.key });
  } catch (err) {
    console.error("[currentSubs] error:", err.message);
    return fail(res, 500, "Failed to fetch subscription");
  }
};

/**
 * PATCH /subscription/cancel — cancels at the end of the paid period (access continues until then)
 */
export const cancelSubscription = async (req, res) => {
  try {
    const stripe = getStripe();
    if (!stripe) return fail(res, 503, "Payments are not configured");

    const existing = await prisma.subscription.findUnique({ where: { userId: req.userId } });
    if (!existing) return fail(res, 404, "No subscription found");
    if (!existing.stripeSubscriptionId) return fail(res, 400, "This subscription cannot be cancelled online");

    await stripe.subscriptions.update(existing.stripeSubscriptionId, { cancel_at_period_end: true });
    const updated = await prisma.subscription.update({
      where: { userId: req.userId },
      data: { cancelAtPeriodEnd: true },
    });
    return res.status(200).json({
      success: true,
      message: "Subscription will end at the close of the current billing period",
      updated,
    });
  } catch (err) {
    console.error("[cancelSubs] error:", err.message);
    return fail(res, 500, "Failed to cancel subscription");
  }
};

/**
 * GET /subscription/all — admin staff
 */
export const getAllSubscriptions = async (req, res) => {
  try {
    const pg = parsePagination(req.query);
    const [subscriptions, total] = await Promise.all([
      prisma.subscription.findMany({
        select: {
          id: true,
          planStatus: true,
          expirationDate: true,
          stripeSubscriptionId: true,
          cancelAtPeriodEnd: true,
          user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
          plan: { select: { id: true, name: true, price: true, features: true } },
          price: true,
          nextBilling: true,
          billingCycle: true,
        },
        orderBy: { expirationDate: "desc" },
        skip: pg.skip,
        take: pg.take,
      }),
      prisma.subscription.count(),
    ]);
    return res.status(200).json({ success: true, subscriptions, meta: pageMeta(pg, total) });
  } catch (err) {
    console.error("[allSubs] error:", err.message);
    return fail(res, 500, "Failed to fetch subscriptions");
  }
};
