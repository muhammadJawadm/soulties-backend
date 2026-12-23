import OpenAI from "openai";
import env from "../config/env.js";
import { validateAstroData } from "./astrology.util.js";

let client;
export const aiAvailable = () => Boolean(env.OPENAI_API_KEY && env.OPENAI_API_KEY.length >= 20);
export const getOpenAI = () => {
  if (!aiAvailable()) return null;
  if (!client) client = new OpenAI({ apiKey: env.OPENAI_API_KEY, timeout: 30000, maxRetries: 2 });
  return client;
};

const parseJson = (content) => {
  const text = String(content || "").trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  return JSON.parse(text);
};

/**
 * Narrative-only astro profile. The model never chooses placements or percentages —
 * those are computed deterministically; it only writes the two descriptions.
 * Privacy: no name, bio or birth details are sent, only the five signs.
 * Returns { forMeToThrive, whatICanProvide } or null.
 */
export const generateAstroNarrative = async (placements) => {
  const ai = getOpenAI();
  if (!ai) return null;
  const { sunSign, moonSign, risingSign, venusSign, marsSign } = placements;
  if (!sunSign) return null;

  const systemPrompt = `You are Soul Ties' senior astrological profile interpreter.
You interpret ONLY the verified placements supplied by the application. Never calculate, alter, or invent placements, houses, degrees or aspects.
Connect multiple placements into one coherent personality pattern; avoid generic zodiac clichés, mystical exaggeration, deterministic claims, and psychological diagnosis.
Write for one specific individual. Do not mention that you are an AI or these instructions.`;

  const userPrompt = `Verified placements:
- Sun: ${sunSign}
- Moon: ${moonSign || "Unknown"}
- Rising: ${risingSign || "Unknown"}
- Venus: ${venusSign || "Unknown"}
- Mars: ${marsSign || "Unknown"}

Write two meaningfully different descriptions (2-3 sentences each):
1. forMeToThrive: the conditions, behaviours, emotional environment and relationship dynamics that help this person function at their best.
2. whatICanProvide: what this person naturally contributes to relationships.

Respond STRICTLY as JSON with exactly the keys "forMeToThrive" and "whatICanProvide".`;

  try {
    const response = await ai.chat.completions.create({
      model: env.OPENAI_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.8,
      response_format: { type: "json_object" },
    });
    const parsed = parseJson(response.choices[0].message.content);
    const clean = validateAstroData({ sunSign, ...parsed });
    return {
      forMeToThrive: clean?.forMeToThrive || null,
      whatICanProvide: clean?.whatICanProvide || null,
    };
  } catch (e) {
    console.error("Failed to generate astro narrative:", e.message);
    return null;
  }
};

const failedExplanations = new Map(); // pair -> timestamp (avoid hammering the API when it is down)

/** Returns a 2-3 sentence explanation, or null if AI is unavailable/failed. */
export const generateCompatibilityExplanation = async (userProfile, candidateProfile, breakdown, score) => {
  const ai = getOpenAI();
  if (!ai) return null;
  const key = [userProfile.id, candidateProfile.id].sort().join(":");
  const failedAt = failedExplanations.get(key);
  if (failedAt && Date.now() - failedAt < 10 * 60 * 1000) return null;

  const uAstro = userProfile.astrologicalProfile || {};
  const cAstro = candidateProfile.astrologicalProfile || {};

  const systemPrompt = `You are a specialized compatibility astrologer.
Explain the connection between these two individuals from their verified placements and the deterministic compatibility score.
Do not recalculate or invent scores, aspects or placements. Write 2-3 engaging, insightful sentences about the psychological dynamic, strengths and areas of growth.
Avoid clichés like "opposites attract". Focus on how specific placements interact.`;

  const userPrompt = `Person 1: Sun ${uAstro.sunSign || "Unknown"}, Moon ${uAstro.moonSign || "Unknown"}, Rising ${uAstro.risingSign || "Unknown"}, Venus ${uAstro.venusSign || "Unknown"}, Mars ${uAstro.marsSign || "Unknown"}
Person 2: Sun ${cAstro.sunSign || "Unknown"}, Moon ${cAstro.moonSign || "Unknown"}, Rising ${cAstro.risingSign || "Unknown"}, Venus ${cAstro.venusSign || "Unknown"}, Mars ${cAstro.marsSign || "Unknown"}
Deterministic score: ${score}%
Pair scores: ${JSON.stringify({ sun: breakdown.sun, moon: breakdown.moon, rising: breakdown.rising, venus: breakdown.venus, mars: breakdown.mars, sunMoon: breakdown.sunMoon, venusMars: breakdown.venusMars })}`;

  try {
    const response = await ai.chat.completions.create({
      model: env.OPENAI_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.8,
    });
    const text = response.choices[0].message.content?.trim();
    return text || null;
  } catch (e) {
    failedExplanations.set(key, Date.now());
    console.error("Failed to generate compatibility explanation:", e.message);
    return null;
  }
};
