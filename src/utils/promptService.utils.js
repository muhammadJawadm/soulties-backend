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

/**
 * Gets the current week number
 */
const getWeekNumber = (date = new Date()) => {
  const startOfYear = new Date(date.getFullYear(), 0, 1);
  const pastDaysOfYear = (date - startOfYear) / 86400000;
  return Math.ceil((pastDaysOfYear + startOfYear.getDay() + 1) / 7);
};

export const getPromptOfTheWeek = async () => {
  const now = new Date();
  const week = getWeekNumber(now);
  const year = now.getFullYear();

  try {
    const dbPrompt = await prisma.weeklyPrompt.findUnique({
      where: { week_year: { week, year } }
    });
    
    if (dbPrompt) return dbPrompt.text;
  } catch (err) {
    console.error("Failed to fetch dynamic prompt:", err);
  }

  return DEFAULT_PROMPTS[week % DEFAULT_PROMPTS.length];
};
