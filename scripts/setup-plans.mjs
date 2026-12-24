/**
 * One command to get subscription plans into a working state:
 *
 *   npm run plans:setup                      add/refresh the 3 real tiers and link them to Stripe
 *   npm run plans:setup -- --remove-legacy   ALSO remove old demo plans (Free/Silver/Gold...) nobody subscribed to
 *
 * Idempotent. Stripe linking needs STRIPE_SECRET_KEY (use the test key while testing).
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { DEFAULT_PLANS, tierKeyForPlan } from "../src/config/tiers.config.js";
import { ensureStripeForPlan } from "../src/services/stripePlan.service.js";

const prisma = new PrismaClient();
const removeLegacy = process.argv.includes("--remove-legacy");
const tierNames = new Set(DEFAULT_PLANS.map((p) => p.name));

async function main() {
  // 1. the three real tiers
  for (const plan of DEFAULT_PLANS) {
    await prisma.subscriptionPlan.upsert({
      where: { name: plan.name },
      update: { description: plan.description, features: plan.features, price: plan.price, duration: plan.duration },
      create: plan,
    });
  }
  console.log(`✔ Tiers present: ${DEFAULT_PLANS.map((p) => `${p.name} ($${p.price})`).join(", ")}`);

  // 2. leftovers from the old demo seed (anything that is not one of the three tiers)
  const all = await prisma.subscriptionPlan.findMany({ include: { _count: { select: { subscriptions: true } } } });
  const legacy = all.filter((p) => !tierNames.has(p.name) && tierKeyForPlan(p) === "FREE");
  if (legacy.length) {
    console.log(`\nLegacy plans found: ${legacy.map((p) => `${p.name} (${p._count.subscriptions} subscribers)`).join(", ")}`);
    if (!removeLegacy) {
      console.log("  -> they still show up in GET /subscription-plan. Remove them with:  npm run plans:setup -- --remove-legacy");
    } else {
      for (const p of legacy) {
        if (p._count.subscriptions > 0) {
          console.log(`  ! kept "${p.name}": ${p._count.subscriptions} member(s) are subscribed to it`);
          continue;
        }
        try {
          await prisma.notification.updateMany({ where: { subscriptionTierId: p.id }, data: { subscriptionTierId: null } });
          await prisma.subscriptionPlan.delete({ where: { id: p.id } });
          console.log(`  ✔ removed "${p.name}"`);
        } catch (e) {
          console.log(`  ! could not remove "${p.name}": ${e.message.split("\n").pop()}`);
        }
      }
    }
  }

  // 3. Stripe product + price for every real tier that has none (checkout fails without stripePriceId)
  console.log("");
  const plans = await prisma.subscriptionPlan.findMany({ where: { name: { in: [...tierNames] } }, orderBy: { name: "asc" } });
  for (const plan of plans) {
    try {
      const wasLinked = Boolean(plan.stripePriceId);
      const updated = await ensureStripeForPlan(plan);
      console.log(`${wasLinked ? "✔ already linked" : "✔ linked to Stripe"}: ${plan.name} -> ${updated.stripePriceId}`);
    } catch (e) {
      console.log(`✖ ${plan.name}: ${e.message}`);
      process.exitCode = 1;
    }
  }
  console.log("\nDone. Check with: GET /v1/api/subscription-plan");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
