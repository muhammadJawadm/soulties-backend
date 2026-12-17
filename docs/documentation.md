# Astrology API Specification — Soulties BE

## Purpose

This document describes the **Astrology / OpenAI integration** API and architecture to:

- Generate a user's astrological profile using OpenAI prompts (sun/moon/rising/venus/mars + narrative sections).
- Persist the astrological profile into the `AstrologicalProfile` model (Prisma).
- Schedule and run a cron job to fetch and save periodic updates (per zodiac sign) into the `Update` + `UpdateBreakdown` models.
- Provide REST endpoints to create, read, update, and fetch updates for users.

This follows the project's **Express + Prisma** conventions and response utilities.

---

## Key Prisma models used (summary)

- `AstrologicalProfile` (one-to-one with `User`) — stores the generated signs and narrative fields.
- `Update` (many per user) — stores frequency, title, content, createdAt and relation to user.
- `UpdateBreakdown` — category-level breakdowns (e.g., Emotions, CareerAndFinances).

(Full model definitions already in schema — this doc references the relevant fields.)

---

## Environment variables (add / confirm)

- `OPENAI_API_KEY` — OpenAI API key
- `OPENAI_MODEL` — e.g. `gpt-4o` or whichever model you use
- `ASTRO_CRON_SCHEDULE` — cron schedule for updates (default: `0 3 * * *` for daily at 03:00)
- `ASTRO_UPDATE_BATCH_SIZE` — how many signs/users to process per run (safety)
- `DATABASE_URL` — postgres connection (existing)

---

## API endpoints

All endpoints must use `successResponse`, `errorResponse`, `notFoundResponse`, `validationErrorResponse` from `utils/response.util.js` and follow the project's `authenticate` middleware convention for protected routes.

### Public / Protected endpoints (summary)

1. **Generate astrological profile (trigger)**

   - Method: `POST`
   - Path: `/api/astrology/generate` (protected)
   - Auth: `authenticate`
   - Body: optional user profile fields (if app wants to override stored profile):

     ```json
     {
       "dateOfBirth": "YYYY-MM-DD",
       "timeOfBirth": "HH:mm",
       "location": "City, Country",
       "userId": "<optional override>"
     }
     ```

   - Behavior: uses user profile data (or request body) to call OpenAI and generate the `AstrologicalProfile` and narrative fields. Saves to DB (create/update). Returns saved profile.

2. **Get astrological profile (me)**

   - Method: `GET`
   - Path: `/api/astrology/me`
   - Auth: `authenticate`
   - Response: `AstrologicalProfile` with selected fields (no sensitive data).

3. **Update astrological profile (manual edits)**

   - Method: `PATCH`
   - Path: `/api/astrology/me`
   - Auth: `authenticate`
   - Body: allowed fields: `forMeToThrive`, `whatICanProvide`, override signs if needed.
   - Behavior: update existing AstrologicalProfile for user.

4. **Get updates for current user**

   - Method: `GET`
   - Path: `/api/astrology/updates` or `/api/updates` (choose one consistent with codebase; recommend `/api/updates/me`)
   - Auth: `authenticate`
   - Query params: `frequency` (optional), `limit`, `offset`
   - Response: list of `Update` records (with `UpdateBreakdown`) for the user.

5. **Admin: Generate/refresh sign-wide content**

   - Method: `POST`
   - Path: `/api/astrology/refresh-sign/:sign` (admin-protected)
   - Auth: `authenticate` + `admin.middleware` (or role check)
   - Behavior: forces regeneration of content for given Zodiac sign and optionally pushes to users.

6. **Webhook / callback (optional)**

   - Method: `POST`
   - Path: `/api/astrology/webhook/openai-callback`
   - Use only if using async OpenAI jobs (not required for sync flows).

---

## Cron job: `astrology.cron.js` (behavior)

**Purpose:** Periodically check for fresh content for zodiac signs and create `Update` records for users who have that zodiac sign in their `AstrologicalProfile`.

**High-level algorithm:**

1. Load zodiac signs (12 total) or a subset configured by `ASTRO_UPDATE_BATCH_SIZE`.
2. For each sign to process:

   - Generate (or fetch cached) content for that sign using OpenAI and the `astrology prompt`.
   - For each user who has that `sunSign` (or other sign preference) and whose privacy settings allow updates:

     - Create a new `Update` row with frequency based on user preference.
     - Create related `UpdateBreakdown` rows for each `AstroCategory` (Emotions, LoveAndRelationship, CareerAndFinances, ForMeToThrive, WhatICanProvide).

   - Optionally: send push notifications / user notifications (enqueue) pointing to new update.

3. Log success/failures. Use exponential backoff and rate-limit OpenAI calls.

**Scheduling:** Use `node-cron` or existing infrastructure. Example schedule: daily or weekly depending on `UpdateFrequency`.

**Idempotency:** Check whether an `Update` already exists for (userId + sign + date) before creating to avoid duplicates.

**Safety:** Throttle OpenAI calls. Use a caching layer (Redis) if repeated sign text is reused across many users.

---

## OpenAI integration — prompt design & examples

**Goal:** Produce consistent structured output (JSON) to be parsed and saved.

**Prompt pattern:**

- System: explain the output JSON schema (sunSign, moonSign, risingSign, venusSign, marsSign, forMeToThrive, whatICanProvide, breakdowns\[])
- User: provide user birth data (date, time, location) and short profile (gender, sexualOrientation, relationshipStatus, personalityType) and request a warm, concise astrology narrative and category breakdowns.

**Example expected JSON output (strictly ask for JSON only):**

```json
{
  "sunSign": "Aries",
  "moonSign": "Leo",
  "risingSign": "Gemini",
  "venusSign": "Libra",
  "marsSign": "Aries",
  "forMeToThrive": "Short paragraph",
  "whatICanProvide": "Short paragraph",
  "breakdowns": [
    { "category": "Emotions", "description": "..." },
    { "category": "LoveAndRelationship", "description": "..." },
    { "category": "CareerAndFinances", "description": "..." },
    { "category": "ForMeToThrive", "description": "..." },
    { "category": "WhatICanProvide", "description": "..." }
  ]
}
```

**Parsing:** Validate the response, fallback to retries when parsing fails. Sanitize text for DB length limits.

---

## Controller: `controllers/astrology.controller.js` (template)

> The controller must follow the project's `try/catch` pattern and use response utilities. Below is a compact template to copy into the project.

```js
import prisma from "../prisma/client.js";
import { generateAstroForUser } from "../utils/astrology.util.js"; // uses libs/openai.js
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../utils/response.util.js";

/**
 * Generate or regenerate astrological profile for current user
 */
export const generateProfile = async (req, res) => {
  try {
    const auth = req.user;
    // get user profile
    const profile = await prisma.userProfile.findUnique({
      where: { userid: auth.id },
    });
    if (!profile) return notFoundResponse(res, "Profile not found");

    // call helper that wraps OpenAI and returns parsed object
    const astro = await generateAstroForUser({ profile, userid: auth.id });

    const saved = await prisma.astrologicalProfile.upsert({
      where: { userid: auth.id },
      update: { ...astro },
      create: { ...astro, userid: auth.id },
      select: {
        id: true,
        sunSign: true,
        moonSign: true,
        risingSign: true,
        forMeToThrive: true,
        whatICanProvide: true,
      },
    });

    return successResponse(res, saved, "Astrological profile generated");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to generate astrological profile");
  }
};

/**
 * Get logged-in user's profile
 */
export const getMyProfile = async (req, res) => {
  try {
    const auth = req.user;
    const profile = await prisma.astrologicalProfile.findUnique({
      where: { userid: auth.id },
    });
    if (!profile)
      return notFoundResponse(res, "Astrological profile not found");
    return successResponse(res, profile, "Profile fetched");
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch profile");
  }
};
```

---

## Routes: `routes/astrology.route.js` (template)

```js
import express from "express";
import {
  generateProfile,
  getMyProfile,
  updateProfile,
} from "../controllers/astrology.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";
import { adminOnly } from "../middlewares/admin.middleware.js"; // optional

const router = express.Router();

router.post("/generate", authenticate, generateProfile);
router.get("/me", authenticate, getMyProfile);
router.patch("/me", authenticate, updateProfile);

// admin-only forced refresh for a sign
router.post(
  "/refresh-sign/:sign",
  authenticate,
  adminOnly,
  async (req, res) => {
    /*...*/
  }
);

export default router;
```

---

## Cron implementation: `jobs/astrology.cron.js` (sketch)

```js
import cron from "node-cron";
import prisma from "../prisma/client.js";
import { generateSignUpdate } from "../utils/astrology.util.js";

const schedule = process.env.ASTRO_CRON_SCHEDULE || "0 3 * * *";

cron.schedule(schedule, async () => {
  console.log("[astro-cron] Start");
  // Example: process signs in batches, cache text per sign
  const signs = ["Aries", "Taurus" /*...*/];
  for (const sign of signs) {
    try {
      const signContent = await generateSignUpdate(sign);
      // find users with this sign
      const users = await prisma.astrologicalProfile.findMany({
        where: { sunSign: sign },
        select: { userId: true },
      });
      for (const u of users) {
        // idempotency: ensure we don't create duplicates for today
        const exists = await prisma.update.findFirst({
          where: {
            userId: u.userId,
            createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
          },
        });
        if (exists) continue;
        const up = await prisma.update.create({
          data: {
            userId: u.userId,
            frequency: "DAILY",
            title: `${sign} — Daily Insight`,
            content: signContent,
            breakdowns: { create: signContent.breakdowns },
          },
        });
      }
    } catch (err) {
      console.error("[astro-cron] sign failed", sign, err);
    }
  }
});
```

---

## Utilities: `utils/astrology.util.js` (responsibilities)

- Build OpenAI prompts (system + user) and request structured JSON.
- Validate and sanitize OpenAI output.
- Convert sign-level generated content into `UpdateBreakdown` array.
- Implement caching (Redis) for sign-level text to avoid repeated OpenAI calls.
- Implement exponential backoff retry for OpenAI errors.

---

## Error handling & rate-limits

- Use retries with jitter for transient OpenAI failures.
- Respect token and concurrency quotas; use `ASTRO_UPDATE_BATCH_SIZE` to limit throughput.
- Log each OpenAI request id and response for debugging (do not store raw API key or PII in logs).

---

## Security & privacy notes

- Only include astrological updates if the user's `PrivacySettings.showZodiac` is `true`.
- Respect `profilePublic` when sending notifications or exposing content.
- Truncate and sanitize long paragraphs before saving to DB to avoid exceeding column limits.

---

## Testing / QA

- Unit test: `generateAstroForUser()` should accept sample profile and return JSON matching schema.
- Integration test: route `POST /api/astrology/generate` should create/update DB row.
- Cron test: run job in staging with small `ASTRO_UPDATE_BATCH_SIZE` & verify `Update` rows are created.

---

## Deployment & operational notes

- Monitor OpenAI usage and set alerts on spending.
- Add a dashboard for cron job success/fail rate.
- If load increases, switch to generating sign-level content once and applying it to all users (cache + template personalization) instead of per-user OpenAI calls.

---

## Next steps (recommended)

1. Implement `utils/astrology.util.js` with robust prompt and parser.
2. Implement controllers & routes using templates above.
3. Create cron job and run on staging for a week to validate content and rate usage.
4. Add admin endpoints to regenerate sign content and preview before publishing to users.
5. Add notifications pipeline to inform users when new `Update` arrives.
