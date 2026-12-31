/**
 * OpenAPI paths for the endpoints added/changed in the hardening release.
 * Merged into the main spec by swagger.js (these entries win over older, hand-written ones).
 */
const bearer = [{ bearerAuth: [] }];
const ok = (description = "OK") => ({ 200: { description }, 400: { description: "Validation error" }, 401: { description: "Unauthorized" } });
const body = (props, required = []) => ({
  required: true,
  content: { "application/json": { schema: { type: "object", required, properties: props } } },
});
const s = (type = "string", extra = {}) => ({ type, ...extra });
const idParam = (name = "id") => ({ name, in: "path", required: true, schema: { type: "string" } });
const page = [
  { name: "page", in: "query", schema: { type: "integer", minimum: 1 } },
  { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100 } },
];
const op = (summary, tags, { auth = true, req, params, responses } = {}) => ({
  summary,
  tags,
  ...(auth ? { security: bearer } : {}),
  ...(params ? { parameters: params } : {}),
  ...(req ? { requestBody: req } : {}),
  responses: responses || ok(),
});

export const additionalTags = [
  { name: "Auth", description: "Registration, login, sessions, email verification, password reset" },
  { name: "Matching", description: "Daily magnetic pulls, tier-gated compatibility, energy-signal unlock" },
  { name: "Chat", description: "Encrypted messaging — unlocked by mutual energy signals" },
  { name: "Safety", description: "Block, unblock, report" },
  { name: "Admin Moderation", description: "Reports, suspensions, verification review (ADMIN/SUPPORT)" },
  { name: "Admin Config", description: "Matching weights and weekly prompts" },
];

export const additionalPaths = {
  "/auth/logout-all": { post: op("Sign out of every device", ["Auth"]) },
  "/auth/password/request": {
    post: op("Request a password-reset code by email (same answer whether or not the account exists)", ["Auth"], {
      auth: false,
      req: body({ email: s() }, ["email"]),
    }),
  },
  "/auth/password/reset": {
    post: op("Reset password with the code. Signs out all devices.", ["Auth"], {
      auth: false,
      req: body({ email: s(), code: s(), newPassword: s("string", { description: "8+ chars, letters and numbers" }) }, ["code", "newPassword"]),
    }),
  },

  "/users/me/images": { post: op("Add a profile photo (max 9)", ["Users"], { req: body({ url: s(), isPrimary: s("boolean"), caption: s() }, ["url"]) }) },
  "/users/me/images/{imageId}": { delete: op("Remove a profile photo", ["Users"], { params: [idParam("imageId")] }) },
  "/users/me/devices": {
    post: op("Register a push-notification device token", ["Users"], { req: body({ token: s(), platform: s("string", { enum: ["ios", "android"] }) }, ["token", "platform"]) }),
    delete: op("Unregister a device token", ["Users"], { req: body({ token: s() }, ["token"]) }),
  },
  "/users/me/verification": {
    post: op("Submit a selfie for profile verification", ["Users"], { req: body({ imageUrl: s() }, ["imageUrl"]) }),
    get: op("Verification status", ["Users"]),
  },
  "/users/{id}": {
    get: op("Another member's privacy-filtered profile + tier-gated compatibility (admin staff get the back-office view)", ["Users"], { params: [idParam()] }),
  },

  "/match": {
    get: op("Today's 3-5 magnetic pulls (refreshed every 24h)", ["Matching"], {
      params: [
        { name: "all", in: "query", schema: { type: "boolean" }, description: "Return the whole ranked pool (paginated)" },
        { name: "focus", in: "query", schema: { type: "string", enum: ["sun", "moon", "rising", "venus", "mars"] }, description: "Luminary Lunar+: only connections whose <planet> harmonises with yours" },
        ...page,
      ],
    }),
  },
  "/match/{matchId}": { get: op("Match detail (breakdown shaped by your subscription tier; AI insight on paid tiers)", ["Matching"], { params: [idParam("matchId")] }) },
  "/match/reveal/{candidateId}": { get: op("Reveal a candidate's profile (only people in your orbit)", ["Matching"], { params: [idParam("candidateId")] }) },
  "/match/suggestions/list": { get: op("Ranked pool with privacy-safe profiles", ["Matching"], { params: page }) },
  "/match/generate": { post: op("Refresh your pool (ignored if refreshed in the last 10 minutes)", ["Matching"]) },
  "/match/connect": {
    post: op("Answer this week's prompt to reach out (sends an energy signal). If they already reached out, chat unlocks.", ["Matching"], {
      req: body({ targetUserId: s(), response: s() }, ["targetUserId", "response"]),
    }),
  },
  "/energy-signal": {
    post: op("Send an energy signal. Mutual signals unlock chat instantly.", ["Matching"], {
      req: body({ receiverId: s(), type: s("string", { enum: ["LIKE", "SONG", "WORD", "REFLECTION", "PROMPT_RESPONSE"] }), content: s() }, ["receiverId"]),
    }),
    get: op("Signals I received (?direction=sent for the ones I sent)", ["Matching"], { params: page }),
  },
  "/weekly-prompt/current": { get: op("This week's prompt", ["Matching"], { auth: false }) },

  "/chat": {
    post: op("Send a message (only between connected members). Stored encrypted at rest.", ["Chat"], { req: body({ receiverId: s(), message: s() }, ["receiverId", "message"]) }),
    get: op("Latest messages (paginated)", ["Chat"], { params: page }),
  },
  "/chat/conversations": { get: op("Inbox: one row per connection with last message and unread count", ["Chat"]) },
  "/chat/{userId}": {
    get: op("Conversation with a member (?limit, ?before=<ISO>) — marks incoming as read", ["Chat"], { params: [idParam("userId")] }),
  },
  "/chat/{userId}/read": { patch: op("Mark a conversation as read", ["Chat"], { params: [idParam("userId")] }) },

  "/preferences/me": {
    get: op("My matching preferences", ["Preferences"]),
    patch: op("Update preferences: age range, distance, interestedIn, love languages, astroFocus (Luminary+)", ["Preferences"], {
      req: body({
        minAge: s("integer"), maxAge: s("integer"), maxDistance: s("integer", { nullable: true }),
        interestedIn: { type: "array", items: s() }, loveLanguages: { type: "array", items: s() }, astroFocus: s("string", { nullable: true }),
      }),
    }),
  },
  "/privacy-settings/me": {
    get: op("My privacy settings", ["Privacy"]),
    patch: op("Update privacy settings (profilePublic, showLocation, showZodiac, showHobbies, showInterests, showActivities, showSocial)", ["Privacy"], {
      req: body({ profilePublic: s("boolean"), showLocation: s("boolean"), showZodiac: s("boolean"), showHobbies: s("boolean"), showInterests: s("boolean"), showActivities: s("boolean"), showSocial: s("boolean") }),
    }),
  },
  "/astrology/events": { get: op("Current retrogrades and how they touch your chart", ["Astrology"]) },

  "/safety/block": { post: op("Block a member", ["Safety"], { req: body({ userId: s() }, ["userId"]) }) },
  "/safety/block/{userId}": { delete: op("Unblock", ["Safety"], { params: [idParam("userId")] }) },
  "/safety/blocked": { get: op("People I have blocked", ["Safety"]) },
  "/safety/report-reasons": { get: op("Allowed report reasons", ["Safety"]) },
  "/safety/report": {
    post: op("Report a member (also blocks them). Enough independent reports auto-suspend the account for review.", ["Safety"], {
      req: body({ userId: s(), reason: s("string", { enum: ["FAKE_PROFILE", "HARASSMENT", "INAPPROPRIATE_CONTENT", "SPAM", "UNDERAGE", "SAFETY_CONCERN", "OTHER"] }), details: s() }, ["userId", "reason"]),
    }),
  },

  "/admin/moderation/reports": { get: op("List user reports (?status=OPEN|REVIEWING|RESOLVED|DISMISSED)", ["Admin Moderation"], { params: page }) },
  "/admin/moderation/reports/{id}": {
    patch: op("Resolve/dismiss a report, optionally suspend/ban/reinstate the user", ["Admin Moderation"], {
      params: [idParam()],
      req: body({ status: s("string", { enum: ["REVIEWING", "RESOLVED", "DISMISSED"] }), resolution: s(), userAction: s("string", { enum: ["SUSPEND", "BAN", "REINSTATE"] }) }, ["status"]),
    }),
  },
  "/admin/moderation/users/{id}/status": {
    patch: op("Set account status", ["Admin Moderation"], { params: [idParam()], req: body({ status: s("string", { enum: ["ACTIVE", "SUSPENDED", "BANNED"] }), reason: s() }, ["status"]) }),
  },
  "/admin/moderation/users/{id}/clear-content": {
    post: op("Remove a member's bio / profile image / photos", ["Admin Moderation"], { params: [idParam()], req: body({ bio: s("boolean"), profileImage: s("boolean"), photos: s("boolean") }) }),
  },
  "/admin/moderation/verify-email": {
    post: op("Mark emails as verified (support tool / QA accounts). Returns verified, alreadyVerified, notFound", ["Admin Moderation"], {
      req: body({ emails: { type: "array", items: s(), example: ["tester1@example.com", "tester2@example.com"] } }, ["emails"]),
    }),
  },
  "/admin/moderation/verifications": { get: op("Pending verification requests", ["Admin Moderation"], { params: page }) },
  "/admin/moderation/verifications/{id}": {
    patch: op("Approve or reject a verification request", ["Admin Moderation"], { params: [idParam()], req: body({ decision: s("string", { enum: ["APPROVED", "REJECTED"] }), note: s() }, ["decision"]) }),
  },

  "/admin/config/matching": {
    get: op("Matching rules: defaults, override, effective", ["Admin Config"]),
    put: op("Save a partial override (weights, astroPairs, engagementWeight, poolSize, …) — live within 60s", ["Admin Config"], { req: body({ weights: s("object"), engagementWeight: s("number"), astroPairs: { type: "array", items: s("object") } }) }),
    delete: op("Reset to defaults", ["Admin Config"]),
  },
  "/admin/config/prompts": {
    get: op("Weekly prompts for a year (?year=)", ["Admin Config"]),
    post: op("Create the prompt for a week", ["Admin Config"], { req: body({ text: s(), week: s("integer"), year: s("integer") }, ["text", "week", "year"]) }),
  },
  "/admin/config/prompts/{id}": {
    patch: op("Edit / deactivate a prompt", ["Admin Config"], { params: [idParam()], req: body({ text: s(), isActive: s("boolean") }) }),
    delete: op("Delete a prompt", ["Admin Config"], { params: [idParam()] }),
  },
  "/subscription-plan/{id}/sync-stripe": { post: op("Create the Stripe product/price for a plan (ADMIN)", ["Subscription Plan"], { params: [idParam()] }) },
  "/subscription/checkout": { post: op("Create a Stripe Checkout session", ["Subscription"], { req: body({ planId: s() }, ["planId"]) }) },
  "/subscription/current": { get: op("My active subscription and tier", ["Subscription"]) },
  "/subscription/cancel": { patch: op("Cancel at the end of the billing period", ["Subscription"]) },
  "/subscription/webhook": { post: op("Stripe webhook (signature-verified, raw body)", ["Subscription"], { auth: false }) },
  "/health": { get: op("Liveness + database check", ["System"], { auth: false }) },
};
