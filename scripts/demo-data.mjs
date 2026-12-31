/**
 * Finds (and optionally removes) leftovers of the old demo seed on a real database.
 *
 *   npm run demo:check              read-only report (safe to run any time)
 *   npm run demo:check -- --delete  also delete what the report lists
 *
 * What counts as demo data (only things we can PROVE came from the old seed):
 *   - an admin whose password is the seed's well-known "admin123"
 *   - a member whose password is the seed's well-known "user123" AND who is subscribed to an old demo plan
 * Real accounts are never matched, because real passwords do not hash to those known values.
 * Admins are only deleted if at least one other admin remains (you would otherwise lock yourself out).
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { DEFAULT_PLANS, tierKeyForPlan } from "../src/config/tiers.config.js";

const prisma = new PrismaClient({ log: ["error"] });
const doDelete = process.argv.includes("--delete");
const tierNames = new Set(DEFAULT_PLANS.map((p) => p.name));

async function main() {
  // ---- admins -------------------------------------------------------------
  const admins = await prisma.admin.findMany({ select: { id: true, email: true, role: true, password: true, createdAt: true }, orderBy: { createdAt: "asc" } });
  console.log(`Admins (${admins.length}):`);
  const demoAdmins = [];
  for (const a of admins) {
    const known = await bcrypt.compare("admin123", a.password);
    if (known) demoAdmins.push(a);
    console.log(`  ${known ? "!! KNOWN DEMO PASSWORD" : "ok"}  ${a.email}  [${a.role}]  created ${a.createdAt.toISOString().slice(0, 10)}`);
  }

  // ---- demo members ---------------------------------------------------------
  const legacyPlanIds = (await prisma.subscriptionPlan.findMany({ select: { id: true, name: true, features: true } }))
    .filter((p) => !tierNames.has(p.name) && tierKeyForPlan(p) === "FREE")
    .map((p) => p.id);
  const candidates = await prisma.user.findMany({
    where: { subscription: { planId: { in: legacyPlanIds } } },
    select: { id: true, email: true, password: true, isOnboarded: true, profile: { select: { fullName: true } } },
  });
  const demoUsers = [];
  for (const u of candidates) if (await bcrypt.compare("user123", u.password)) demoUsers.push(u);
  console.log(`\nMembers on old demo plans: ${candidates.length}; confirmed demo accounts (password "user123"): ${demoUsers.length}`);
  for (const u of demoUsers) console.log(`  ${u.email}  (${u.profile?.fullName ?? "no name"})`);

  // ---- action ---------------------------------------------------------------
  if (!demoAdmins.length && !demoUsers.length) {
    console.log("\nNothing to clean up.");
    return;
  }
  if (!doDelete) {
    console.log("\nNothing was changed. To delete the items marked above run:  npm run demo:check -- --delete");
    return;
  }

  const remainingAdmins = admins.length - demoAdmins.length;
  if (demoAdmins.length && remainingAdmins < 1) {
    console.log("\n! Not deleting the demo admin: it is your ONLY admin. Create your own admin first (POST /admin/auth/register while logged in, or set DEFAULT_ADMIN_* and run seed:essentials), then run this again.");
  } else {
    for (const a of demoAdmins) {
      await prisma.admin.delete({ where: { id: a.id } });
      console.log(`✔ deleted admin ${a.email}`);
    }
  }
  for (const u of demoUsers) {
    await prisma.user.delete({ where: { id: u.id } });
    console.log(`✔ deleted demo member ${u.email}`);
  }
  console.log("\nDone. Re-run without --delete to confirm; then `npm run plans:setup -- --remove-legacy` can remove the old plans.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
