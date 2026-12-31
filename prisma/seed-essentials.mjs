/**
 * Production-safe seed: only creates what the app needs to function.
 *   - catalogues members pick from during onboarding (hobbies, interests, activities)
 *   - the three paid tiers from the client document (prices 11.11 / 22.22 / 33.33)
 *   - the first admin account, ONLY if no admin exists and DEFAULT_ADMIN_EMAIL /
 *     DEFAULT_ADMIN_PASSWORD are set in the environment (never a hard-coded password)
 * Idempotent: safe to run repeatedly.
 *
 * Run:  npm run seed:essentials
 * Then link the paid plans to Stripe:  POST /subscription-plan/:id/sync-stripe  (admin)
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_PLANS } from "../src/config/tiers.config.js";
import { passwordError, isEmail } from "../src/utils/validators.util.js";

const prisma = new PrismaClient();

const HOBBIES = ["Reading", "Cooking", "Yoga", "Gaming", "Hiking", "Photography", "Painting", "Dancing", "Gardening", "Writing", "Music", "Cycling"];
const INTERESTS = ["Astrology", "Technology", "Travel", "Art", "Spirituality", "Meditation", "Film", "Fitness", "Nature", "Food", "Fashion", "Books"];
const ACTIVITIES = ["Meditation", "Running", "Swimming", "Journaling", "Stargazing", "Tarot", "Crystal Healing"];
const SOCIAL_ACTIVITIES = [
  "Outdoor & Nature Lovers", "Festivals & Events", "Community & Social Causes", "Nightlife & Socializing",
  "Work & Career-Oriented", "Tech & Startups", "Family & Home Life", "Health & Wellness",
  "Group Meditation", "Yoga Class",
];

async function main() {
  console.log("Seeding essentials...");

  await prisma.hobby.createMany({ data: HOBBIES.map((name) => ({ name })), skipDuplicates: true });
  await prisma.interest.createMany({ data: INTERESTS.map((name) => ({ name })), skipDuplicates: true });
  await prisma.activity.createMany({ data: ACTIVITIES.map((name) => ({ name })), skipDuplicates: true });
  await prisma.socialActivity.createMany({ data: SOCIAL_ACTIVITIES.map((name) => ({ name })), skipDuplicates: true });

  for (const plan of DEFAULT_PLANS) {
    await prisma.subscriptionPlan.upsert({
      where: { name: plan.name },
      update: { description: plan.description, features: plan.features, price: plan.price, duration: plan.duration },
      create: plan,
    });
  }
  console.log(`✔ ${DEFAULT_PLANS.length} subscription tiers`);

  if ((await prisma.admin.count()) === 0) {
    const email = process.env.DEFAULT_ADMIN_EMAIL?.trim();
    const password = process.env.DEFAULT_ADMIN_PASSWORD;
    if (!email || !password) {
      console.log("ℹ No admin exists. Set DEFAULT_ADMIN_EMAIL and DEFAULT_ADMIN_PASSWORD (or call POST /admin/auth/register once) to create the first admin.");
    } else if (!isEmail(email) || passwordError(password) || password.length < 12) {
      console.error("✖ DEFAULT_ADMIN_EMAIL must be a valid email and DEFAULT_ADMIN_PASSWORD at least 12 characters with letters and numbers. Admin NOT created.");
      process.exitCode = 1;
    } else {
      await prisma.admin.create({
        data: { fullName: "Super Admin", email: email.toLowerCase(), password: await bcrypt.hash(password, 12) /* one-off: stronger than the runtime default */, role: "ADMIN", profile: { create: {} } },
      });
      console.log(`✔ First admin created: ${email}`);
    }
  } else {
    console.log("✔ Admin already exists — not touched");
  }
  console.log("Essentials seeded.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
