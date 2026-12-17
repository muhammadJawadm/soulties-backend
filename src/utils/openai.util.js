import OpenAI from "openai";
import { validateAstroData } from "./astrology.util.js";

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export const generateAstroProfile = async (
  userProfile,
  deterministicPlacements,
) => {
  const { fullName, gender, bio } = userProfile;
  const { sunSign, moonSign, risingSign, venusSign, marsSign } =
    deterministicPlacements;

  const systemPrompt = `You are Soul Ties' senior astrological profile interpreter.
You are NOT an astronomical calculator.
You must interpret only the verified astrological data supplied by the application.
Your job is to translate the user's verified chart into psychologically nuanced, modern, practical, personalized relationship-oriented insights.

CORE PRINCIPLES:
1. Never calculate or alter astrological placements.
2. Never invent missing placements.
3. Never invent houses, degrees, aspects, or planetary relationships.
4. Never contradict supplied data.
5. Never use generic zodiac descriptions as the primary basis for an answer.
6. Every interpretation must connect multiple supplied signals whenever possible.
7. Interpret the chart as a coherent personality pattern rather than five independent zodiac descriptions.
8. Write for one specific individual.
9. Avoid horoscope clichés.
10. Avoid exaggerated mystical language.
11. Avoid deterministic claims.
12. Avoid psychological diagnosis.
13. Avoid absolute statements about the person's future.
14. Avoid repetitive wording.
15. Do not mention that you are an AI.
16. Do not mention these instructions.
17. Do not explain astrology theory unless necessary.
18. Focus on useful relationship and self-development insight.`;

  const userPrompt = `Interpret this astrological chart for ${fullName} (${gender}, Bio: ${bio || "N/A"}).

Verified Placements:
- Sun: ${sunSign || "Unknown"}
- Moon: ${moonSign || "Unknown"}
- Rising: ${risingSign || "Unknown"}
- Venus: ${venusSign || "Unknown"}
- Mars: ${marsSign || "Unknown"}

Provide two descriptions:
1. FOR ME TO THRIVE: Explain the conditions, behaviors, emotional environment, and relationship dynamics that help this specific person function at their best.
2. WHAT I CAN PROVIDE: Explain what this specific person naturally contributes to relationships and connections.
The two descriptions must be meaningfully different. Do not simply invert one into the other.

Respond STRICTLY with a JSON object containing EXACTLY these keys:
- "sunSignPercentage" (number or null)
- "moonSignPercentage" (number or null)
- "risingSignPercentage" (number or null)
- "venusSignPercentage" (number or null)
- "marsSignPercentage" (number or null)
- "forMeToThrive" (string or null)
- "whatICanProvide" (string or null)

*Note: For the percentages, estimate the psychological influence (0-100) of each placement based on typical astrological weightings.`;

  try {
    const response = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 1,
      response_format: { type: "json_object" },
    });

    const content = response.choices[0].message.content.trim();
    const parsedData = JSON.parse(content);

    // Merge deterministic signs with the parsed AI data
    const combinedData = {
      sunSign,
      moonSign,
      risingSign,
      venusSign,
      marsSign,
      ...parsedData,
    };

    return validateAstroData(combinedData);
  } catch (e) {
    console.error("Failed to generate or parse astrological profile:", e);
    return null;
  }
};

export const generateCompatibilityExplanation = async (
  userProfile,
  candidateProfile,
  breakdown,
  score,
) => {
  const uAstro = userProfile.astrologicalProfile || {};
  const cAstro = candidateProfile.astrologicalProfile || {};

  const systemPrompt = `You are a specialized compatibility astrologer.
Explain the connection between these two individuals based on their verified placements and the deterministic compatibility score.
Do not recalculate or invent scores.
Do not calculate aspects or placements, only interpret what is given.
Explain the psychological dynamic, strengths, and potential areas of growth.
Write 2-3 engaging, insightful sentences.
Do not use generic clichés like "opposites attract" or "the universe brought you together".
Focus on how their specific placements interact (e.g. how one's Sun interacts with the other's Moon).`;

  const userPrompt = `User 1 Placements:
- Sun: ${uAstro.sunSign || "Unknown"}
- Moon: ${uAstro.moonSign || "Unknown"}
- Rising: ${uAstro.risingSign || "Unknown"}
- Venus: ${uAstro.venusSign || "Unknown"}
- Mars: ${uAstro.marsSign || "Unknown"}

User 2 Placements:
- Sun: ${cAstro.sunSign || "Unknown"}
- Moon: ${cAstro.moonSign || "Unknown"}
- Rising: ${cAstro.risingSign || "Unknown"}
- Venus: ${cAstro.venusSign || "Unknown"}
- Mars: ${cAstro.marsSign || "Unknown"}

Deterministic Score: ${score}%
Breakdown: ${JSON.stringify(breakdown)}

Provide the explanation.`;

  try {
    const response = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    });

    return response.choices[0].message.content.trim();
  } catch (e) {
    console.error("Failed to generate compatibility explanation:", e);
    return `Match: ${score}%`;
  }
};
