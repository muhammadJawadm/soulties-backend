import cron from "node-cron";
import OpenAI from "openai";
import prisma from "../prisma/client.js";
import { generateMatchesForUser } from "../utils/matchService.utils.js";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const generateSingleHoroscope = async (profile, frequency) => {
  try {
    const userProfile = profile.user?.profile;
    const preferences = profile.user?.preferences;

    const birthDetails = userProfile
      ? `Date of Birth: ${userProfile.dateOfBirth}, Time of Birth: ${userProfile.timeOfBirth || "N/A"}, Location of Birth: ${userProfile.locationOfBirth || "N/A"}`
      : "N/A";

    const personalDetails = userProfile
      ? `Gender: ${userProfile.gender || "N/A"}, Relationship Status: ${userProfile.relationshipStatus || "N/A"}, Personality Type: ${userProfile.personalityType || "N/A"}`
      : "N/A";

    const systemPrompt = `You are a professional Western astrologer with extensive expertise in natal astrology, psychological astrology, and horoscope interpretation.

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

    const userPrompt = `
      Please generate a ${frequency} personalized horoscope based EXACTLY on the following data.
      User's Birthday and Birth Details MUST be utilized for context:
      ${birthDetails}

      User Personal Details:
      ${personalDetails}

      Astrological Placements:
      - Sun: ${profile.sunSign}
      - Moon: ${profile.moonSign ?? "N/A"}
      - Rising: ${profile.risingSign ?? "N/A"}
      - Venus: ${profile.venusSign ?? "N/A"}
      - Mars: ${profile.marsSign ?? "N/A"}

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
      }
    `;

    const completion = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 1,
      response_format: { type: "json_object" },
    });

    const updateData = JSON.parse(completion.choices[0].message.content);

    await prisma.$transaction(async (prismaTx) => {
      const update = await prismaTx.update.create({
        data: {
          frequency: frequency,
          title: updateData.title,
          content: updateData.content,
          userId: profile.userId,
        },
      });

      if (Array.isArray(updateData.categories)) {
        await prismaTx.updateBreakdown.createMany({
          data: updateData.categories.map((c) => ({
            category: c.category,
            description: c.description,
            updateId: update.id,
          })),
        });
      }
    });

    try {
      await generateMatchesForUser(profile.userId);
    } catch (err) {
      console.error(
        `❌ Failed to refresh matches for user ${profile.userId}`,
        err,
      );
    }
  } catch (err) {
    console.error(
      `❌ Failed to generate ${frequency} horoscope for user ${profile.userId}`,
      err,
    );
  }
};

export const generateInitialHoroscopesForUser = async (userId) => {
  console.log(
    `🔮 Generating initial horoscopes (Daily, Weekly, Monthly) for newly registered user ${userId}...`,
  );
  try {
    const profile = await prisma.astrologicalProfile.findUnique({
      where: { userId },
      include: {
        user: {
          include: {
            profile: true,
            preferences: true,
          },
        },
      },
    });

    if (!profile) {
      console.error(`❌ AstrologicalProfile not found for user ${userId}`);
      return;
    }

    // Await all parallel generation
    await Promise.all([
      generateSingleHoroscope(profile, "DAILY"),
      generateSingleHoroscope(profile, "WEEKLY"),
      generateSingleHoroscope(profile, "MONTHLY"),
    ]);

    console.log(`✅ Initial horoscopes generated for user ${userId}`);
  } catch (err) {
    console.error(
      `❌ Failed to generate initial horoscopes for user ${userId}`,
      err,
    );
  }
};

const generateHoroscopeUpdates = async (frequency) => {
  console.log(`🔮 Running ${frequency} astrology update job...`);

  try {
    const profiles = await prisma.astrologicalProfile.findMany({
      include: {
        user: {
          include: {
            profile: true,
            preferences: true,
          },
        },
      },
    });

    for (const profile of profiles) {
      await generateSingleHoroscope(profile, frequency);
    }

    console.log(`✅ ${frequency} astrology updates generated successfully`);
  } catch (err) {
    console.error(`❌ ${frequency} astrology job failed`, err);
  }
};

const startAstrologyCrons = () => {
  // Daily: Midnight every day
  cron.schedule("0 0 * * *", () => generateHoroscopeUpdates("DAILY"));

  // Weekly: Midnight on Sunday (0)
  cron.schedule("0 0 * * 0", () => generateHoroscopeUpdates("WEEKLY"));

  // Monthly: Midnight on the 1st of every month
  cron.schedule("0 0 1 * *", () => generateHoroscopeUpdates("MONTHLY"));

  console.log("🕒 Astrology cron jobs scheduled (Daily, Weekly, Monthly).");
};

export default startAstrologyCrons;
