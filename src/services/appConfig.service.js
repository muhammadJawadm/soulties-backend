import prisma from "../prisma/client.js";
import { DEFAULT_MATCHING_CONFIG, deepMerge } from "../config/matching.config.js";

let cache = { at: 0, value: DEFAULT_MATCHING_CONFIG };
const TTL = 60 * 1000;

/** Effective matching config = defaults + admin override (cached 60s). */
export const getMatchingConfig = async () => {
  if (Date.now() - cache.at < TTL) return cache.value;
  try {
    const row = await prisma.appConfig.findUnique({ where: { key: "matching" } });
    cache = { at: Date.now(), value: deepMerge(DEFAULT_MATCHING_CONFIG, row?.value) };
  } catch (err) {
    console.warn("[config] could not load matching config, using defaults:", err.message);
    cache = { at: Date.now(), value: DEFAULT_MATCHING_CONFIG };
  }
  return cache.value;
};

export const getMatchingOverride = async () =>
  (await prisma.appConfig.findUnique({ where: { key: "matching" } }))?.value ?? {};

export const setMatchingOverride = async (value, adminId) => {
  await prisma.appConfig.upsert({
    where: { key: "matching" },
    update: { value, updatedBy: adminId },
    create: { key: "matching", value, updatedBy: adminId },
  });
  cache = { at: 0, value: DEFAULT_MATCHING_CONFIG };
};

export const resetMatchingOverride = async () => {
  await prisma.appConfig.deleteMany({ where: { key: "matching" } });
  cache = { at: 0, value: DEFAULT_MATCHING_CONFIG };
};
