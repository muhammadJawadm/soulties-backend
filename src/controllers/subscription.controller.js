import prisma from "../prisma/client.js";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: "2022-11-15",
});

/**
 * POST /subscriptions/checkout
 * Body: { planId }
 * Creates a Stripe checkout session for the user
 */
export const createCheckoutSession = async (req, res) => {
  console.log("[checkout] Session creation started. Body:", req.body);

  try {
    const { planId } = req.body;

    if (!planId) {
      return res.status(400).json({ error: "planId is required" });
    }

    const plan = await prisma.subscriptionPlan.findUnique({
      where: { id: planId },
    });

    if (!plan) {
      console.warn("[checkout] Plan not found for planId:", planId);
      return res.status(404).json({ error: "Plan not found" });
    }

    if (!plan.stripePriceId) {
      console.warn("[checkout] stripePriceId not set for plan:", planId);
      return res
        .status(400)
        .json({ error: "stripePriceId not set for this plan" });
    }

    const user = req.user;

    if (!user?.email) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    console.log(`[checkout] Creating Stripe session for user ${user.id}, plan ${plan.id}, price ${plan.stripePriceId}`);

    // Create Stripe Checkout Session
    const session = await stripe.checkout.sessions.create({
      customer_email: user.email,
      payment_method_types: ["card"],
      line_items: [
        {
          price: plan.stripePriceId,
          quantity: 1,
        },
      ],
      mode: "subscription",
      success_url: `${process.env.FRONTEND_URL}/subscription-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.FRONTEND_URL}/subscription-cancel`,
      metadata: {
        userId: user.id,
        planId: plan.id,
      },
    });

    console.log("[checkout] Session created:", session.id);

    return res.status(200).json({
      message: "Checkout session created",
      session,
    });
  } catch (err) {
    console.error("[checkout] createCheckoutSession error:", err);
    return res.status(500).json({ error: "Failed to create checkout session" });
  }
};


/**
 * POST /subscriptions/webhook
 * Stripe webhook listener (subscription events)
 */
export const stripeWebhook = async (req, res) => {
  const sig = req.headers["stripe-signature"];
  let event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error("[webhook] Signature verification failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  console.log(`[webhook] Received event: ${event.type}`);

  const data = event.data.object;

  switch (event.type) {
    case "checkout.session.completed": {
      const stripeSubscriptionId = data.subscription;
      const customerEmail = data.customer_email;

      console.log(`[webhook] checkout.session.completed — email: ${customerEmail}, stripeSubscriptionId: ${stripeSubscriptionId}`);

      const user = await prisma.user.findUnique({
        where: { email: customerEmail },
      });

      if (!user) {
        console.error(`[webhook] No user found for email: ${customerEmail}`);
        break;
      }

      console.log(`[webhook] Found user: ${user.id}`);

      let stripeSubscription;
      try {
        stripeSubscription = await stripe.subscriptions.retrieve(stripeSubscriptionId);
      } catch (err) {
        console.error(`[webhook] Failed to retrieve Stripe subscription ${stripeSubscriptionId}:`, err.message);
        break;
      }

      const priceId = stripeSubscription.items.data[0].price.id;
      console.log(`[webhook] Stripe price ID: ${priceId}`);

      const plan = await prisma.subscriptionPlan.findFirst({
        where: { stripePriceId: priceId },
      });

      if (!plan) {
        console.error(`[webhook] No subscription plan found for stripePriceId: ${priceId}`);
        break;
      }

      console.log(`[webhook] Matched plan: ${plan.id} (${plan.name})`);

      const expirationDate = new Date(stripeSubscription.current_period_end * 1000);

      try {
        await prisma.subscription.upsert({
          where: { userId: user.id },
          update: {
            planId: plan.id,
            planStatus: "ACTIVE",
            expirationDate,
            stripeSubscriptionId,  
          },
          create: {
            userId: user.id,
            planId: plan.id,
            planStatus: "ACTIVE",
            expirationDate,
            stripeSubscriptionId,
          },
        });
        console.log(`[webhook] Subscription upserted successfully for user: ${user.id}`);
      } catch (err) {
        console.error(`[webhook] Failed to upsert subscription for user ${user.id}:`, err);
      }

      break;
    }

    case "customer.subscription.updated": {
      const stripeSubscriptionId = data.id;
      const status = data.status; // "active" | "past_due" | "canceled" etc.
      const expirationDate = new Date(data.current_period_end * 1000);

      console.log(`[webhook] customer.subscription.updated — stripeSubscriptionId: ${stripeSubscriptionId}, status: ${status}`);

      try {
        const sub = await prisma.subscription.findFirst({
          where: { stripeSubscriptionId },
        });

        if (sub) {
          await prisma.subscription.update({
            where: { id: sub.id },
            data: {
              planStatus: status === "active" ? "ACTIVE" : "INACTIVE",
              expirationDate,
            },
          });
          console.log(`[webhook] Subscription updated for stripeSubscriptionId: ${stripeSubscriptionId}`);
        } else {
          console.warn(`[webhook] No DB subscription found for stripeSubscriptionId: ${stripeSubscriptionId}`);
        }
      } catch (err) {
        console.error(`[webhook] Failed to update subscription for ${stripeSubscriptionId}:`, err);
      }

      break;
    }

    case "invoice.payment_failed": {
      const stripeSubscriptionId = data.subscription;
      console.log(`[webhook] invoice.payment_failed — stripeSubscriptionId: ${stripeSubscriptionId}`);

      try {
        const sub = await prisma.subscription.findFirst({
          where: { stripeSubscriptionId },
        });

        if (sub) {
          await prisma.subscription.update({
            where: { id: sub.id },
            data: { planStatus: "INACTIVE" },
          });
          console.log(`[webhook] Marked subscription INACTIVE for stripeSubscriptionId: ${stripeSubscriptionId}`);
        } else {
          console.warn(`[webhook] No DB subscription found for stripeSubscriptionId: ${stripeSubscriptionId}`);
        }
      } catch (err) {
        console.error(`[webhook] Failed to handle payment_failed for ${stripeSubscriptionId}:`, err);
      }

      break;
    }

    case "customer.subscription.deleted": {
      const stripeSubscriptionId = data.id;
      console.log(`[webhook] customer.subscription.deleted — stripeSubscriptionId: ${stripeSubscriptionId}`);

      try {
        const sub = await prisma.subscription.findFirst({
          where: { stripeSubscriptionId },
        });

        if (sub) {
          await prisma.subscription.update({
            where: { id: sub.id },
            data: { planStatus: "CANCELLED" },
          });
          console.log(`[webhook] Marked subscription CANCELLED for stripeSubscriptionId: ${stripeSubscriptionId}`);
        }
      } catch (err) {
        console.error(`[webhook] Failed to handle subscription.deleted for ${stripeSubscriptionId}:`, err);
      }

      break;
    }

    default:
      console.log(`[webhook] Unhandled event type: ${event.type}`);
  }

  res.status(200).json({ received: true });
};

/**
 * GET /subscriptions/current
 */
export const getCurrentSubscription = async (req, res) => {
  try {
    const auth = req.user;
    console.log(`[currentSubs] Fetching for user: ${auth.id}`);

    const subscription = await prisma.subscription.findUnique({
      where: { userId: auth.id },
      select: {
        id: true,
        planStatus: true,
        expirationDate: true,
        stripeSubscriptionId: true,
        plan: {
          select: {
            id: true,
            name: true,
            price: true,
            features: true,
          },
        },
      },
    });

    if (!subscription) {
      console.log(`[currentSubs] No subscription record found for user: ${auth.id}`);
      return res.status(404).json({ error: "No active subscription found" });
    }

    if (subscription.planStatus !== "ACTIVE") {
      console.log(`[currentSubs] Subscription found but status is: ${subscription.planStatus}`);
      return res.status(404).json({ error: "No active subscription found" });
    }

    console.log(`[currentSubs] Active subscription found for user: ${auth.id}`);
    return res.status(200).json({ subscription });
  } catch (err) {
    console.error("[currentSubs] getCurrentSubscription error:", err);
    return res.status(500).json({ error: "Failed to fetch subscription" });
  }
};

/**
 * PATCH /subscriptions/cancel
 */
export const cancelSubscription = async (req, res) => {
  try {
    const auth = req.user;
    console.log(`[cancelSubs] Cancel requested for user: ${auth.id}`);

    const existing = await prisma.subscription.findUnique({
      where: { userId: auth.id },
    });

    if (!existing) {
      return res.status(404).json({ error: "No subscription found" });
    }

    if (!existing.stripeSubscriptionId) {
      console.error(`[cancelSubs] stripeSubscriptionId missing for subscription: ${existing.id}`);
      return res.status(500).json({ error: "Stripe subscription ID not found — cannot cancel" });
    }

    console.log(`[cancelSubs] Cancelling Stripe subscription: ${existing.stripeSubscriptionId}`);

    await stripe.subscriptions.update(existing.stripeSubscriptionId, {
      cancel_at_period_end: true,
    });

    const updated = await prisma.subscription.update({
      where: { userId: auth.id },
      data: { planStatus: "CANCELLED" },
    });

    console.log(`[cancelSubs] Subscription cancelled for user: ${auth.id}`);
    return res.status(200).json({ message: "Subscription cancelled", updated });
  } catch (err) {
    console.error("[cancelSubs] cancelSubscription error:", err);
    return res.status(500).json({ error: "Failed to cancel subscription" });
  }
};

/**
 * GET /subscriptions/all
 * Admin-only: Get all subscriptions in the system
 */
export const getAllSubscriptions = async (req, res) => {
  try {
    const subscriptions = await prisma.subscription.findMany({
      select: {
        id: true,
        planStatus: true,
        expirationDate: true,
        stripeSubscriptionId: true,
        user: {
          select: {
            id: true,
            email: true,
            profile: {
              select: { fullName: true },
            },
          },
        },
        plan: {
          select: {
            id: true,
            name: true,
            price: true,
            features: true,
          },
        },
        price: true,
        nextBilling: true,
        billingCycle: true,
      },
    });

    return res.status(200).json({ subscriptions });
  } catch (err) {
    console.error("[allSubs] getAllSubscriptions error:", err);
    return res.status(500).json({ error: "Failed to fetch subscriptions" });
  }
};
