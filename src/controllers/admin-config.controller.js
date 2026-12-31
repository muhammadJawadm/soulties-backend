import prisma from "../prisma/client.js";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";
import { DEFAULT_MATCHING_CONFIG, validateMatchingOverride, deepMerge } from "../config/matching.config.js";
import { TIERS } from "../config/tiers.config.js";
import {
  getMatchingOverride,
  setMatchingOverride,
  resetMatchingOverride,
} from "../services/appConfig.service.js";
import { auditLog } from "../utils/audit.util.js";
import { getIsoWeek } from "../utils/promptService.utils.js";
import { isNonEmptyString } from "../utils/validators.util.js";

/**
 * Matching rules: defaults, the saved override, and the effective result.
 */
export const getMatchingConfigAdmin = async (_req, res) => {
  try {
    const override = await getMatchingOverride();
    return successResponse(
      res,
      { defaults: DEFAULT_MATCHING_CONFIG, override, effective: deepMerge(DEFAULT_MATCHING_CONFIG, override), tiers: TIERS },
      "Matching configuration fetched"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch configuration");
  }
};

/**
 * Save a matching override (partial object, deep-merged over the defaults).
 */
export const updateMatchingConfig = async (req, res) => {
  try {
    const problems = validateMatchingOverride(req.body);
    if (problems.length) return validationErrorResponse(res, problems.map((message) => ({ field: "body", message })));
    await setMatchingOverride(req.body, req.adminId);
    auditLog(req, "MATCHING_CONFIG_UPDATED", JSON.stringify(req.body).slice(0, 900));
    return successResponse(res, deepMerge(DEFAULT_MATCHING_CONFIG, req.body), "Matching configuration saved (applies within a minute)");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to save configuration");
  }
};

export const resetMatchingConfig = async (req, res) => {
  try {
    await resetMatchingOverride();
    auditLog(req, "MATCHING_CONFIG_RESET");
    return successResponse(res, DEFAULT_MATCHING_CONFIG, "Matching configuration reset to defaults");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to reset configuration");
  }
};

// --------------------------- Weekly prompts ---------------------------------
const promptFields = (b) => {
  const errors = [];
  if (!isNonEmptyString(b.text, 300)) errors.push({ field: "text", message: "text is required (max 300 characters)" });
  const week = Number(b.week);
  const year = Number(b.year);
  if (!Number.isInteger(week) || week < 1 || week > 53) errors.push({ field: "week", message: "week must be 1-53" });
  if (!Number.isInteger(year) || year < 2024 || year > 2100) errors.push({ field: "year", message: "year is invalid" });
  return { errors, week, year };
};

/** Public: this week's prompt (admin text or the default rotation) */
export const currentPrompt = async (_req, res) => {
  const { getPromptOfTheWeek } = await import("../utils/promptService.utils.js");
  return successResponse(res, { ...getIsoWeek(), text: await getPromptOfTheWeek() }, "Prompt fetched");
};

export const listPrompts = async (req, res) => {
  try {
    const year = Number(req.query.year) || getIsoWeek().year;
    const prompts = await prisma.weeklyPrompt.findMany({ where: { year }, orderBy: { week: "asc" } });
    return successResponse(res, prompts, "Prompts fetched");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch prompts");
  }
};

export const createPrompt = async (req, res) => {
  try {
    const { errors, week, year } = promptFields(req.body || {});
    if (errors.length) return validationErrorResponse(res, errors);
    const exists = await prisma.weeklyPrompt.findUnique({ where: { week_year: { week, year } } });
    if (exists) return errorResponse(res, "A prompt already exists for that week", 409);
    const prompt = await prisma.weeklyPrompt.create({ data: { text: req.body.text.trim(), week, year, isActive: req.body.isActive ?? true } });
    auditLog(req, "PROMPT_CREATED", `${year}-W${week}`);
    return successResponse(res, prompt, "Prompt created", 201);
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to create prompt");
  }
};

export const updatePrompt = async (req, res) => {
  try {
    const existing = await prisma.weeklyPrompt.findUnique({ where: { id: req.params.id } });
    if (!existing) return notFoundResponse(res, "Prompt not found");
    const { text, isActive } = req.body || {};
    if (text !== undefined && !isNonEmptyString(text, 300)) return validationErrorResponse(res, [{ field: "text", message: "Invalid text" }]);
    const prompt = await prisma.weeklyPrompt.update({
      where: { id: existing.id },
      data: { ...(text !== undefined && { text: text.trim() }), ...(isActive !== undefined && { isActive: Boolean(isActive) }) },
    });
    auditLog(req, "PROMPT_UPDATED", `${existing.year}-W${existing.week}`);
    return successResponse(res, prompt, "Prompt updated");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to update prompt");
  }
};

export const deletePrompt = async (req, res) => {
  try {
    const existing = await prisma.weeklyPrompt.findUnique({ where: { id: req.params.id } });
    if (!existing) return notFoundResponse(res, "Prompt not found");
    await prisma.weeklyPrompt.delete({ where: { id: existing.id } });
    auditLog(req, "PROMPT_DELETED", `${existing.year}-W${existing.week}`);
    return successResponse(res, null, "Prompt deleted");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to delete prompt");
  }
};
