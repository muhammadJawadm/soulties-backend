import cron from "node-cron";
import { Prisma } from "@prisma/client";
import prisma from "../prisma/client.js";
import env from "../config/env.js";
import { generateHoroscopeUpdates, generateInitialHoroscopesForUser } from "../services/horoscope.service.js";
import { getTodaysPulls, refreshPool } from "../services/match.service.js";
import { computeAndStoreChart } from "../services/astro.service.js";
import { mapLimit } from "../utils/concurrency.util.js";
import { sendPushToUsers } from "../utils/push.util.js";

// Re-exported for the controllers that trigger a first horoscope after profile creation
export { generateInitialHoroscopesForUser };

/** Back-fills charts for profiles that have birth data but no computed chart yet (e.g. geocoding was down). */
let repairCursor;
export const repairMissingCharts = async () => {
  const rows = await prisma.userProfile.findMany({
    where: {
      user: {
        astrologicalProfile: {
          is: { OR: [{ chart: { equals: Prisma.DbNull } }, { chart: { equals: Prisma.JsonNull } }] },
        },
      },
    },
    select: { id: true, userId: true },
    orderBy: { id: "asc" },
    take: 100,
    ...(repairCursor ? { skip: 1, cursor: { id: repairCursor } } : {}),
  });
  // Walk through the backlog across runs so a few permanently-failing profiles cannot starve the rest
  repairCursor = rows.length === 100 ? rows[rows.length - 1].id : undefined;
  const failures = [];
  await mapLimit(rows, 2, async (r) => {
    if (!(await computeAndStoreChart(r.userId))) failures.push(r.userId);
  });
  if (rows.length) console.log(`🔧 Chart repair: ${rows.length - failures.length}/${rows.length} fixed`);
};

/**
 * Daily "magnetic pulls" for members who were active in the last 7 days, so their orbit is
 * ready when they open the app. Inactive members are computed lazily on their next visit.
 */
export const refreshDailyPulls = async () => {
  console.log("🧲 Refreshing daily pulls...");
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  let cursor;
  let total = 0;
  while (true) {
    const users = await prisma.user.findMany({
      where: { status: "ACTIVE", isOnboarded: true, lastActiveAt: { gte: since }, astrologicalProfile: { is: { sunSign: { not: null } } } },
      select: { id: true },
      orderBy: { id: "asc" },
      take: 100,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    if (!users.length) break;
    cursor = users[users.length - 1].id;
    const ready = [];
    await mapLimit(users, 4, async (u) => {
      await refreshPool(u.id);
      const pulls = await getTodaysPulls(u.id);
      if (pulls.length) ready.push(u.id);
    });
    total += users.length;
    await sendPushToUsers(ready, {
      title: "Your cosmic connections are ready 🧲",
      body: "See who the stars pulled into your orbit today.",
      data: { event: "daily_pulls" },
    });
  }
  console.log(`✅ Daily pulls refreshed for ${total} members`);
};

/** Housekeeping: expired tokens/codes and very old event rows. */
export const cleanup = async () => {
  const now = new Date();
  const [tokens, otps] = await Promise.all([
    prisma.userToken.deleteMany({ where: { OR: [{ expiresAt: { lt: now } }, { isValid: false }] } }),
    prisma.otpVerification.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 24 * 3600 * 1000) } } }),
  ]);
  await prisma.dailyPull.deleteMany({ where: { date: { lt: new Date(now.getTime() - 30 * 24 * 3600 * 1000) } } });
  console.log(`🧹 Cleanup: ${tokens.count} tokens, ${otps.count} codes removed`);
};

const safe = (name, fn) => async () => {
  try {
    await fn();
  } catch (err) {
    console.error(`❌ Cron job "${name}" failed:`, err.message);
  }
};

/**
 * Registers all scheduled jobs. They run inside the API process, so run a single instance.
 */
const startAstrologyCrons = () => {
  const opts = { timezone: env.CRON_TIMEZONE };
  const jobs = [
    cron.schedule("0 0 * * *", safe("daily-horoscope", () => generateHoroscopeUpdates("DAILY")), opts),
    cron.schedule("0 0 * * 0", safe("weekly-horoscope", () => generateHoroscopeUpdates("WEEKLY")), opts),
    cron.schedule("0 0 1 * *", safe("monthly-horoscope", () => generateHoroscopeUpdates("MONTHLY")), opts),
    // after the horoscopes so members get one combined morning refresh
    cron.schedule("30 0 * * *", safe("daily-pulls", refreshDailyPulls), opts),
    cron.schedule("0 3 * * *", safe("cleanup", cleanup), opts),
    cron.schedule("*/30 * * * *", safe("chart-repair", repairMissingCharts), opts),
  ];
  console.log(`🕒 Cron jobs scheduled (${env.CRON_TIMEZONE}): horoscopes, daily pulls, cleanup, chart repair`);
  return jobs;
};

export default startAstrologyCrons;
