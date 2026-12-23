import prisma from "../prisma/client.js";

const DEFAULT_PROMPTS = [
  "What's your cosmic love language?",
  "If your soul had a color today, what would it be?",
  "What's a dream you've never shared with anyone?",
  "How does your sun sign show up in your morning routine?",
  "What energetic shift are you feeling this week?",
  "What's one thing that instantly makes you feel connected to someone?",
  "If we were to travel to any planet, which one would you choose?",
];

/** ISO-8601 week number and its ISO year (week 1 contains the first Thursday). */
export const getIsoWeek = (date = new Date()) => {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return { week, year: d.getUTCFullYear() };
};

/** Admin-managed prompt for this week (WeeklyPrompt table) or a rotating default. */
export const getPromptOfTheWeek = async () => {
  const { week, year } = getIsoWeek();
  try {
    const dbPrompt = await prisma.weeklyPrompt.findUnique({ where: { week_year: { week, year } } });
    if (dbPrompt?.isActive) return dbPrompt.text;
  } catch (err) {
    console.error("Failed to fetch dynamic prompt:", err.message);
  }
  return DEFAULT_PROMPTS[week % DEFAULT_PROMPTS.length];
};
