import prisma from "../prisma/client.js";
import env from "../config/env.js";
import { getOpenAI } from "../utils/openai.util.js";
import { calculateTransits } from "../utils/astrologyCalculator.util.js";
import { mapLimit } from "../utils/concurrency.util.js";
import { sendPushToUsers } from "../utils/push.util.js";

const CATEGORIES = ["Emotions", "LoveAndRelationship", "CareerAndFinances", "ForMeToThrive", "WhatICanProvide"];

const SYSTEM_PROMPT = `You are a professional Western astrologer with extensive expertise in natal astrology, psychological astrology, and horoscope interpretation.

Your role is to interpret astrological data—not calculate it.

The astrological chart provided by the application is already accurate. Never recalculate, infer, or invent missing astrological information.

## Core Rules

- Use ONLY the astrological placements provided.
- Never assume unknown planets, aspects, houses, degrees, retrogrades, or birth time.
- If a placement is missing, ignore it completely.
- Never mention missing information.
- Never contradict the provided chart.
- Never generate generic horoscope filler.
- Every interpretation must connect multiple supplied signals whenever possible. Do not interpret the chart as five independent zodiac descriptions.
- Write for one specific individual.
- Do not mention that you are an AI.
- Do not explain astrology theory unless necessary.

## Interpretation Style

Write as if speaking directly to one individual.

The reading should feel:
- Deeply personal
- Emotionally intelligent
- Insightful
- Encouraging
- Professional
- Modern
- Specific
- Natural

Avoid sounding mystical, exaggerated, or overly spiritual. Avoid psychological diagnosis.

Do not use clichés such as:
- "The universe has a plan."
- "Everything happens for a reason."
- "Trust the universe."
- "Good things are coming."
- "Manifest your dreams."
- "Your energy is shifting."

Instead, explain WHY the chart suggests certain tendencies.

Always synthesize placements together instead of describing each one independently.

Example:
Instead of:
"You have Leo Sun."
"You have Pisces Moon."
Write:
"Your confidence naturally draws people toward you, yet emotionally you often process experiences more deeply than others realize. This creates a balance between outward courage and inward sensitivity."

The reading should always feel cohesive rather than like separate planet descriptions.

## Prediction Rules

Never make absolute predictions or deterministic claims.

Avoid statements like:
- You will...
- This definitely happens...
- You are destined...

Prefer:
- You may notice...
- This period favors...
- You are likely to...
- The chart suggests...
- There is increased potential for...

## Writing Quality

Every section should provide new insight.
Avoid repetition.
Avoid generic motivational advice.
Explain personality, emotional tendencies, opportunities, challenges, and practical actions.
Provide useful, actionable guidance.

## Frequency

When the requested horoscope is:
DAILY
Focus on today's emotional climate, opportunities, mindset, communication, productivity, relationships, and practical decisions.

WEEKLY
Focus on evolving themes, momentum, opportunities, and challenges over the coming week.

MONTHLY
Focus on larger emotional cycles, personal growth, relationships, career development, and habits.

YEARLY
Focus on long-term themes, transformation, major life lessons, career evolution, relationships, finances, and personal development.

## Output

Return ONLY valid JSON.
Do not include markdown.
Do not include explanations.
Do not include code fences.
Do not include additional text outside the JSON.`;

const PLANET_LABEL = (p) => p.charAt(0).toUpperCase() + p.slice(1);

/** Human-readable current sky, used to ground the horoscope in real transits. */
export const describeTransits = (t) => {
  if (!t) return "No transit data available.";
  const lines = Object.entries(t.planets)
    .filter(([name]) => ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"].includes(name))
    .map(([name, v]) => `${PLANET_LABEL(name)} in ${v.sign}${v.retrograde ? " (retrograde)" : ""}`);
  return lines.join("; ");
};

/** Start of the current day / ISO-ish week (Mon) / month in UTC for de-duplication. */
export const periodStart = (frequency, now = new Date()) => {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (frequency === "WEEKLY") d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  if (frequency === "MONTHLY") d.setUTCDate(1);
  return d;
};

const RETRO_NOTES = {
  mercury: "Mercury retrograde invites you to double-check messages and plans before committing.",
  venus: "Venus retrograde asks you to revisit what you value in love and relationships.",
  mars: "Mars retrograde suggests redirecting energy rather than forcing outcomes.",
};

/** Deterministic horoscope used when AI is unavailable, so the feature never shows empty. */
export const buildFallbackHoroscope = (profile, frequency, transits) => {
  const sun = profile.sunSign || "your sign";
  const moon = profile.moonSign;
  const retro = (transits?.retrogrades || []).filter((p) => RETRO_NOTES[p]).map((p) => RETRO_NOTES[p]);
  const label = { DAILY: "today", WEEKLY: "this week", MONTHLY: "this month" }[frequency];
  const content =
    `With your Sun in ${sun}${moon ? ` and Moon in ${moon}` : ""}, ${label} favours steady, honest connection. ` +
    (retro.length ? retro.join(" ") + " " : "") +
    `Notice where you feel most like yourself and let that guide who you open up to.`;
  return {
    title: `Your ${frequency.toLowerCase()} cosmic outlook`,
    content,
    categories: [
      { category: "Emotions", description: `Your ${moon || sun} nature asks for patience with your own feelings ${label}.` },
      { category: "LoveAndRelationship", description: "Lead with sincerity; the connections that last are the ones that feel easy to be honest in." },
      { category: "CareerAndFinances", description: "Keep commitments small and clear; consistent effort beats a burst of intensity." },
      { category: "ForMeToThrive", description: profile.forMeToThrive || "Make room for rest, reflection and people who feel safe." },
      { category: "WhatICanProvide", description: profile.whatICanProvide || "Your attention and presence are the gift you bring to others." },
    ],
  };
};

const buildUserPrompt = (profile, frequency, transits) => {
  const userProfile = profile.user?.profile;
  const birthDetails = userProfile
    ? `Date of Birth: ${userProfile.dateOfBirth?.toISOString?.().slice(0, 10) ?? userProfile.dateOfBirth}, Time of Birth: ${userProfile.timeOfBirth || "N/A"}`
    : "N/A";
  const personalDetails = userProfile
    ? `Gender: ${userProfile.gender || "N/A"}, Relationship Status: ${userProfile.relationshipStatus || "N/A"}`
    : "N/A";
  return `
Please generate a ${frequency} personalized horoscope based EXACTLY on the following data.
${birthDetails}
User Personal Details: ${personalDetails}

Natal placements:
- Sun: ${profile.sunSign}
- Moon: ${profile.moonSign ?? "N/A"}
- Rising: ${profile.risingSign ?? "N/A"}
- Venus: ${profile.venusSign ?? "N/A"}
- Mars: ${profile.marsSign ?? "N/A"}

Current sky (verified transits for ${new Date().toISOString().slice(0, 10)}): ${describeTransits(transits)}
Use these transits (including any retrogrades) as the basis for what is changing, and relate them to the natal placements above.

Include advice based on:
- For Me To Thrive: ${profile.forMeToThrive ?? "personal growth"}
- What I Can Provide: ${profile.whatICanProvide ?? "contributions to others"}

Return ONLY the JSON structure:
{
  "title": "string",
  "content": "string",
  "categories": [
    { "category": "Emotions", "description": "string" },
    { "category": "LoveAndRelationship", "description": "string" },
    { "category": "CareerAndFinances", "description": "string" },
    { "category": "ForMeToThrive", "description": "string" },
    { "category": "WhatICanProvide", "description": "string" }
  ]
}`;
};

/**
 * Generates ONE horoscope (idempotent per period). Returns the created Update id or null.
 */
export const generateSingleHoroscope = async (profile, frequency, { transits = calculateTransits() } = {}) => {
  try {
    const exists = await prisma.update.findFirst({
      where: { userId: profile.userId, frequency, createdAt: { gte: periodStart(frequency) } },
      select: { id: true },
    });
    if (exists) return null;

    let data = null;
    const ai = getOpenAI();
    if (ai) {
      try {
        const completion = await ai.chat.completions.create({
          model: env.OPENAI_MODEL,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: buildUserPrompt(profile, frequency, transits) },
          ],
          temperature: 0.9,
          response_format: { type: "json_object" },
        });
        data = JSON.parse(completion.choices[0].message.content);
      } catch (err) {
        console.error(`[horoscope] AI failed for ${profile.userId}, using fallback:`, err.message);
      }
    }
    if (!data?.title || !data?.content) data = buildFallbackHoroscope(profile, frequency, transits);

    const categories = (Array.isArray(data.categories) ? data.categories : [])
      .filter((c) => CATEGORIES.includes(c?.category) && typeof c?.description === "string")
      .map((c) => ({ category: c.category, description: c.description }));

    const created = await prisma.$transaction(async (tx) => {
      const update = await tx.update.create({
        data: {
          frequency,
          title: String(data.title).slice(0, 200),
          content: String(data.content),
          userId: profile.userId,
        },
      });
      if (categories.length) {
        await tx.updateBreakdown.createMany({
          data: categories.map((c) => ({ ...c, updateId: update.id })),
        });
      }
      return update;
    });
    return created.id;
  } catch (err) {
    console.error(`❌ Failed to generate ${frequency} horoscope for user ${profile.userId}`, err.message);
    return null;
  }
};

const profileInclude = { user: { include: { profile: true, preferences: true } } };

export const generateInitialHoroscopesForUser = async (userId) => {
  try {
    const profile = await prisma.astrologicalProfile.findUnique({ where: { userId }, include: profileInclude });
    if (!profile?.sunSign) return;
    const transits = calculateTransits();
    await Promise.all(
      ["DAILY", "WEEKLY", "MONTHLY"].map((f) => generateSingleHoroscope(profile, f, { transits }))
    );
  } catch (err) {
    console.error(`❌ Failed to generate initial horoscopes for user ${userId}`, err.message);
  }
};

/**
 * Batch job: generates `frequency` horoscopes for recently-active users, a page at a time with
 * bounded AI concurrency. Sends a push notification when daily horoscopes are ready.
 */
export const generateHoroscopeUpdates = async (frequency) => {
  console.log(`🔮 Running ${frequency} astrology update job...`);
  const transits = calculateTransits();
  const activeSince = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  let cursor;
  let done = 0;
  const notified = [];

  while (true) {
    const profiles = await prisma.astrologicalProfile.findMany({
      where: {
        sunSign: { not: null },
        user: {
          status: "ACTIVE",
          OR: [{ lastActiveAt: null }, { lastActiveAt: { gte: activeSince } }],
        },
      },
      include: profileInclude,
      orderBy: { id: "asc" },
      take: 100,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    if (!profiles.length) break;
    cursor = profiles[profiles.length - 1].id;

    const results = await mapLimit(profiles, env.AI_CONCURRENCY, (p) =>
      generateSingleHoroscope(p, frequency, { transits })
    );
    results.forEach((r, i) => {
      if (typeof r === "string") {
        done++;
        notified.push(profiles[i].userId);
      }
    });
  }

  if (frequency === "DAILY") {
    for (let i = 0; i < notified.length; i += 200) {
      await sendPushToUsers(notified.slice(i, i + 200), {
        title: "Your daily horoscope is ready ✨",
        body: "See what the stars have in store for you today.",
        data: { event: "daily_horoscope" },
      });
    }
  }
  console.log(`✅ ${frequency} astrology updates generated for ${done} users`);
};
