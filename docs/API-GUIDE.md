# Soul Ties — API Guide (for mobile developers)

Interactive docs (try requests in the browser): `https://<host>/api-docs`
Health check: `GET /v1/api/health`

---

## 1. Basics

| | |
|---|---|
| **Base URL** | `https://<host>/v1/api` |
| **Format** | JSON (`Content-Type: application/json`). Uploads use `multipart/form-data` |
| **Auth header** | `Authorization: Bearer <accessToken>` |
| **IDs** | UUID strings |
| **Dates** | ISO-8601 UTC (`2026-06-15T14:30:00.000Z`). Birth date is sent as `YYYY-MM-DD`, birth time as `HH:mm` (24h) |
| **Real-time** | Socket.IO on the same host (section 9) |

### Response envelope
```json
{ "success": true,  "message": "Login successful", "data": { } }
{ "success": false, "message": "Validation failed", "errors": [ { "field": "email", "message": "A valid email is required" } ] }
```
List endpoints that are paginated also return `"meta": { "page": 1, "limit": 50, "total": 120, "totalPages": 3 }`.
Pagination: `?page=1&limit=50` (default 50, max 100).
A few older endpoints (subscription, media) also add an `error` string next to `message` — always read `message`.

### Status codes
| Code | Meaning / what the app should do |
|---|---|
| 200 / 201 | OK / created |
| 400 | Validation problem — show `errors[].message` next to `errors[].field` |
| 401 | Token missing, invalid or expired → try **refresh once**; if that fails go to login |
| 403 | Not allowed: unverified email (`data.requiresVerification`), suspended account, or a locked feature/tier. Read `message` |
| 404 | Not found — **also used for blocked or removed people**, show "not available" |
| 409 | Duplicate (already signalled, already reported, …) |
| 429 | Daily signal limit reached (30/day) — try again tomorrow |
| 5xx | Server problem — generic message, retry later |


### Tokens
* `accessToken` — short-lived (its lifetime is set on the server). Send on every request.
* `refreshToken` — long-lived (default 30 days), one per device.
  `POST /auth/refresh { refreshToken }` returns a **new pair**. The old refresh token stops working immediately — **always store the new one**.
* Password change, password reset, "log out everywhere" and suspension invalidate access tokens right away (you will get `401`).
* Store both tokens in the platform secure storage (Keychain / Keystore).

### Subscription tiers (what the server unlocks)
`tier` is one of `FREE`, `COSMIC_ALCHEMIST`, `LUMINARY_LUNAR`, `DIVINE_ORACLE`. The server never sends data a tier has not unlocked;
responses include `lockedFeatures` so the app can show an upgrade prompt. Details in section 6.

---

## 2. The main journeys

**Sign up**
`POST /auth/register` → (email arrives with a 6-digit code) → `POST /auth/verify` → `POST /auth/login`.
`register` already returns tokens, so the app can show the "enter your code" screen immediately. Until the email is verified the member can browse their own
profile but **cannot send signals or chat** (`403 requiresVerification`), and `login` is refused.

**Social sign-in (Google/Apple via Firebase)**
App signs in with Firebase → `POST /auth/social-login { idToken }` → if `data.user.isOnboarded` is `false`, show the onboarding screens and finish with `POST /auth/complete-onboarding`.

**Every day**
`GET /match` → 3-5 people ("magnetic pulls", refreshed daily) → open one: `GET /match/{id}` or `GET /match/reveal/{userId}` →
reach out with `POST /energy-signal` (song/word/reflection) or `POST /match/connect` (answer the weekly prompt) →
**when the other person reaches back, chat unlocks** (`connected: true`) → `POST /chat`.

**Chat is locked until both people have sent each other a signal.** Both signals become the first two messages of the conversation.

---

## 3. Auth

| Method & path | Auth | Body | Returns |
|---|---|---|---|
| `POST /auth/check-email` | – | `{ email }` | `data.isUnique` |
| `POST /auth/check-phone` | – | `{ phoneNumber }` (`+15551234567`) | `data.isUnique` |
| `POST /auth/register` | – | see below | `201` `{ id, email, accessToken, refreshToken, requiresVerification: true }` |
| `POST /auth/verify` | – | `{ email, code }` | `200` — email verified |
| `POST /auth/verify/resend` | – | `{ email }` | always `200` (1 code per minute) |
| `POST /auth/login` | – | `{ identifier, password }` (`identifier` = email **or** phone number) | `{ user, accessToken, refreshToken, matches: [] }` |
| `POST /auth/social-login` | – | `{ idToken }` (Firebase ID token) | `{ user, accessToken, refreshToken }` |
| `POST /auth/refresh` | – | `{ refreshToken }` | `{ accessToken, refreshToken }` |
| `POST /auth/logout` | – | `{ refreshToken }` | `200` (this device only) |
| `POST /auth/logout-all` | user | – | `200` — every device |
| `POST /auth/password/request` | – | `{ email }` | always `200` (never reveals whether the account exists) |
| `POST /auth/password/reset` | – | `{ email, code, newPassword }` | `200` — all devices are signed out |
| `POST /auth/complete-onboarding` | user | see below | `200` |

**Register body**
```json
{
  "email": "sam@example.com",
  "password": "Passw0rd123",           // 8+ chars, at least one letter and one number
  "fullName": "Sam Rivera",
  "gender": "Male",                    // free text — the app decides the options
  "dateOfBirth": "1994-05-30",         // must be 18+
  "timeOfBirth": "14:30",              // HH:mm 24h
  "locationOfBirth": "London, UK",
  "birthLatitude": 51.5074,            // STRONGLY recommended (place autocomplete) — gives exact Rising sign & houses
  "birthLongitude": -0.1278,
  "latitude": 40.7,                    // optional: current location (enables the distance filter)
  "longitude": -74.0,
  "country": "UK", "bio": "…", "profileImage": "https://…",
  "phoneNumber": "+447700900123",      // optional, must be unique
  "hobbies": ["<id>"], "interests": ["<id>"], "socialActivities": ["<id>"],   // ids from the catalogue endpoints
  "isPrivate": false, "showLocation": true
}
```
Validation errors come back as `400` with one entry per bad field. Duplicate email/phone → `400` with a message.
After sign-up the server builds the birth chart, the first matches and horoscopes in the background (a few seconds).

**Login `user` object:** `{ id, email, isVerified, isOnboarded, profile, astrologicalProfile }`.
`403 { data: { requiresVerification: true } }` means "show the verification-code screen".

**Complete onboarding** (social sign-in members, or to update preferences in one go). All fields optional **except** that the first time you must send
`fullName, gender, dateOfBirth, timeOfBirth, locationOfBirth`. Other fields: `bio, profileImage, country, phoneNumber, birthLatitude, birthLongitude, latitude, longitude,
hobbies[], interests[], socialActivities[]` (id arrays — they *replace* the current selection), `soulmateBelief, sharedSpirituality, independenceInLove` (booleans),
`loveLanguages[]`, `relationshipType`, `compatibilityFocus` (enums in section 14), `minAge, maxAge, maxDistance, interestedIn[]`.

---

## 4. My profile and settings

All **user** auth.

| Method & path | Body / query | Notes |
|---|---|---|
| `GET /users/me` | – | Full profile: `profile` (incl. birth data — it is *your* data), `astrologicalProfile`, `preferences`, `privacySettings`, `hobbies`, `interests`, `socialActivities`, `UserImage`, `subscription`, plus `age` and `tier` |
| `PATCH /users/me` | any of `fullName, gender, bio, profileImage, images[] (max 9 urls), country, location, latitude, longitude, birthLatitude, birthLongitude, sexualOrientation, ethnicity, personalityType, relationshipStatus, educationLevel, locationOfBirth, zodiacPreference, dateOfBirth, timeOfBirth, phoneNumber, email, question` | Unknown fields are ignored. Changing birth date/time/place returns `astroRefreshing: true` (chart is rebuilt in the background — re-fetch in a few seconds). Changing `email` makes it unverified again and sends a new code |
| `POST /users/me/change-password` | `{ oldPassword, newPassword }` | Returns a **new** `{ accessToken, refreshToken }` and signs out other devices |
| `DELETE /users/me` | `{ password }` | Permanently deletes the account and all data (social-login accounts need no password) |
| `POST /users/me/images` | `{ url, isPrimary?, caption? }` | Max 9. `url` = the `fileUrl` returned by `POST /media`. `isPrimary: true` also sets the profile picture |
| `DELETE /users/me/images/{imageId}` | – | |
| `POST /users/me/devices` | `{ token, platform: "ios"\|"android" }` | Register the FCM push token (do this after every login and when the token rotates) |
| `DELETE /users/me/devices` | `{ token }` | Call on logout |
| `POST /users/me/verification` | `{ imageUrl }` | Submit a selfie for the "verified" badge. `GET /users/me/verification` → `{ status: UNVERIFIED\|PENDING\|APPROVED\|REJECTED, latest }` |
| `GET /preferences/me` · `PATCH /preferences/me` | `minAge, maxAge (18-120), maxDistance (km or null = anywhere), interestedIn[] (genders; empty = everyone), loveLanguages[], relationshipType, compatibilityFocus, soulmateBelief, sharedSpirituality, independenceInLove, astroFocus` | `astroFocus` (`sun/moon/rising/venus/mars`) is Luminary Lunar+ only (`403` otherwise). Distance only applies when both people have shared a location |
| `GET /privacy-settings/me` · `PATCH /privacy-settings/me` | booleans: `profilePublic, showLocation, showZodiac, showHobbies, showInterests, showActivities, showSocial` | `profilePublic: false` → only connected people see the full profile; others see name, age, photo only |

**Catalogues** (public lists to fill pickers; returns `data: [{ id, name, … }]`)
`GET /hobby`, `GET /interest`, `GET /social-activity`.
My selections: `GET /hobby/me/list`, `POST /hobby/me/add { hobbyId }`, `POST /hobby/me/remove { hobbyId }`; same for `/interest/me/*` (`interestId`) and `/social-activity/me/*` (`socialActivityId`). Each returns my updated list.

---

## 5. Astrology

| Method & path | Notes |
|---|---|
| `GET /astrology/profile` | My chart summary: `sunSign, moonSign, risingSign, venusSign, marsSign` (+ `*SignPercentage` influence weights), `forMeToThrive`, `whatICanProvide`, and `chart` (all planets, houses, ascendant, `hasBirthTime`, `moonApproximate`). Rising sign and houses are `null` without birth time + coordinates |
| `POST /astrology/generate` | Rebuild my chart now (normally automatic) |
| `GET /updates/me?frequency=DAILY\|WEEKLY\|MONTHLY` | My horoscopes, newest first: `{ id, frequency, title, content, createdAt, breakdowns: [{ category, description }] }`. Categories: `Emotions, LoveAndRelationship, CareerAndFinances, ForMeToThrive, WhatICanProvide` |
| `GET /astrology/updates` | The 5 latest horoscopes |
| `GET /astrology/events` | Current sky + retrogrades and how each touches *my* chart: `{ asOf, sky:{planet:{sign,retrograde}}, retrogrades:[{planet,sign,theme,guidance,personalImpact,touchesYourPlacements}] }` |
| `GET /weekly-prompt/current` (public) | `{ week, year, text }` — this week's question |

New horoscopes are generated daily/weekly/monthly; a push `daily_horoscope` is sent when the daily one is ready.

---

## 6. Matching

### `GET /match` — today's pulls
Returns 3-5 cards (same ones all day, new set every day). Query: `?all=true` (whole ranked pool, paginated) · `?focus=moon` (Luminary Lunar+: only people whose Moon harmonises with yours; values `sun|moon|rising|venus|mars`, `403` below that tier).

```json
{
  "id": "<suggestionId>",              // use this in GET /match/{id}
  "pullId": "…", "rank": 1, "date": "2026-06-15",
  "percentage": 78,                    // overall compatibility 0-100
  "orbit": { "radius": 3.4, "theta": 212, "normalizedX": -2.88, "normalizedY": -1.8 },   // where to draw the orb
  "energySignature": "Fire-Fixed | Water-Cardinal",
  "isBlurred": true,                   // client blurs the photo until they connect
  "tier": "FREE",
  "breakdown": { "overall": 78, "sun": 90, "moon": 70, "rising": 64,
                 "coreIdentityMatch": 90, "emotionalCompatibility": 70, "firstImpressionMatch": 64 },
  "lockedFeatures": ["venus","mars","details","sunMoon","venusMars","extraPlanets","houseOverlays"],
  "suggestedUser": {
    "id": "…", "isVerified": false,
    "profile": { "fullName": "Alex", "age": 29, "gender": "Female", "profileImage": "…", "energySignature": "…",
                 "bio": "…", "images": [], "country": "UK" },        // bio/images/country only if their privacy allows
    "astrologicalProfile": { "sunSign": "Leo", "moonSign": "Pisces", "risingSign": "Libra", "venusSign": "Taurus", "marsSign": "Aries" },
    "lifestyle": { "hobbies": [], "interests": [], "activities": [] },
    "restricted": true                // present when the person keeps their profile private
  }
}
```
Never included for other people: email, phone, exact birth date/time/place, coordinates.
Notifications: a push `daily_pulls` arrives when the day's set is ready.

### What each tier sees in `breakdown`
Values are 0-100, or `null` when a placement is missing (e.g. no birth time).

| Tier | Keys |
|---|---|
| `FREE` | `overall, sun, moon, rising, coreIdentityMatch, emotionalCompatibility, firstImpressionMatch` |
| `COSMIC_ALCHEMIST` | + `venus, cosmicCompatibility, loveLanguages, sharedLoveLanguages[], lifestyle, sharedInterests[], needsFit` and an AI insight in `description` |
| `LUMINARY_LUNAR` | + `mars, sunMoon, venusMars, extraPlanets{mercury,jupiter,saturn,uranus,neptune,pluto}` and the `?focus=` filter |
| `DIVINE_ORACLE` | + `houseOverlays` = `{ available, yourPlanetsInTheirHouses[{planet,house,meaning,karmic}], theirPlanetsInYourHouses[…], highlights[] }` (`available:false` + `reason` if a birth time is missing) |

`lockedFeatures` lists what is missing for the viewer's tier — use it to render lock icons / upgrade prompts.

### Other matching endpoints
| Method & path | Notes |
|---|---|
| `GET /match/{id}` | Detail for one card (`id` = card id or the person's user id). Returns `id, percentage, description` (text insight; template text on FREE, AI text on paid tiers), `compatibilityBreakdown`, `lockedFeatures`, `tier`, `orbit`, `energySignature`, `isBlurred`, `connected`, `suggestedUser` |
| `GET /match/reveal/{userId}` | "Tap an orb": full privacy-filtered profile + `prompt` (this week's question), `connected`, `compatibilityScore`, `compatibilityBreakdown`, `lockedFeatures`, `orbit`. Only people in your orbit can be revealed (`404` otherwise) |
| `GET /users/{id}` | Another member's privacy-filtered profile + compatibility (same shape idea as reveal) |
| `GET /match/suggestions/list` | The ranked pool, paginated |
| `POST /match/generate` | Force a refresh of your pool (ignored if refreshed in the last 10 minutes) |
| `POST /match/connect` | `{ targetUserId, response }` — answer this week's prompt (≤1000 chars). This **is** an energy signal. Returns `{ signal, match, connected, chatUnlocked }` |

---

## 7. Energy signals (the first move)

| Method & path | Notes |
|---|---|
| `POST /energy-signal` | `{ receiverId, type, content }`. `type`: `LIKE` (content optional), `SONG`, `WORD`, `REFLECTION` (content required, ≤1000 chars). Returns `201 { signal, isMatch, connected, chatUnlocked }` |
| `GET /energy-signal` | Signals **I received** (inbox), newest first. `?direction=sent` for ones I sent. Each has `sender{id, profile{fullName,profileImage}}` |
| `GET /energy-signal/{id}` · `DELETE /energy-signal/{id}` · `DELETE /energy-signal` | Read one / delete one / delete all mine |
| `GET /energy-signal/types` | List of allowed types |

Rules: you can't signal yourself, blocked people or already-connected people (`409 "You are already connected"`); the same type to the same person twice → `409`;
max 30 signals per day (`429`). **If the other person has already signalled you, `connected` is `true` and chat is open instantly** — show a "It's a match!" screen.
The other person gets a push `energy_signal`; both get `new_match` when connected.

---

## 8. Chat

| Method & path | Notes |
|---|---|
| `GET /chat/conversations` | Inbox: `[{ user:{id,profile{fullName,profileImage}}, connectedAt, unreadCount, lastMessage:{id,message,timestamp,senderId} \| null }]`, newest first |
| `GET /chat/{userId}?limit=100&before=<ISO>` | Messages with that person, **oldest → newest**. `meta.hasMore` tells you to load older ones with `before=<timestamp of the oldest you have>`. Opening a conversation marks incoming messages as read |
| `POST /chat` | `{ receiverId, message }` (≤2000 chars) → `201` the message `{ id, message, timestamp, isRead, sender, receiver }`. `403` until connected; `404` if blocked/removed |
| `PATCH /chat/{userId}/read` | Mark that conversation read |
| `DELETE /chat/{messageId}` | Delete one of **my** messages |
| `GET /chat` | Flat list of latest messages (paginated) — normally use `/conversations` instead |

Messages are encrypted at rest on the server and returned as plain text to the two participants.

---

## 9. Real-time (Socket.IO)

```js
import { io } from "socket.io-client";
const socket = io("https://<host>", { path: "/socket.io", auth: { token: accessToken }, transports: ["websocket"] });
socket.on("message:new", (m) => { /* same object as POST /chat returns */ });
socket.on("match:connected", ({ userId }) => { /* chat just unlocked with userId */ });
socket.on("connect_error", (e) => { /* "unauthorized" → refresh the access token and reconnect */ });
```
Use a member access token (admin tokens are refused). Re-create the socket after each token refresh. Sending is always via `POST /chat`.
When the app is in the background, rely on push notifications.

---

## 10. Safety

| Method & path | Notes |
|---|---|
| `POST /safety/block` | `{ userId }` — they vanish from each other's matches, profiles and chat |
| `DELETE /safety/block/{userId}` · `GET /safety/blocked` | Unblock / list |
| `GET /safety/report-reasons` | `FAKE_PROFILE, HARASSMENT, INAPPROPRIATE_CONTENT, SPAM, UNDERAGE, SAFETY_CONCERN, OTHER` |
| `POST /safety/report` | `{ userId, reason, details? }` → `201`. Reporting also blocks the person. `409` if you already reported them for that reason. Enough independent reports suspend the account pending review |

---

## 11. Notifications

* **In-app list:** `GET /notification/me` → `data: [{ id, isRead, deliveredAt, notification:{ title, message, createdAt } }]`, `meta.unread` = badge count.
  `PATCH /notification/me/{id}/read` · `PATCH /notification/me/read-all`.
* **Push (FCM):** register the token with `POST /users/me/devices`. Every push has `notification{title, body}` and `data.event`:

| `data.event` | When | Extra data |
|---|---|---|
| `energy_signal` | someone sent you a signal | `fromUserId` |
| `new_match` | chat unlocked | `userId` |
| `new_message` | new chat message (text not included) | `fromUserId` |
| `daily_pulls` | today's connections are ready | – |
| `daily_horoscope` | today's horoscope is ready | – |
| `verification` | verification approved / rejected | – |
| `content_removed` | a moderator removed profile content | – |
| `subscription_active`, `payment_failed` | billing events | – |
| `admin_notification` | broadcast from the team | `notificationId` |

---

## 12. Subscriptions (Stripe)

| Method & path | Notes |
|---|---|
| `GET /subscription-plan` (public) | `[{ id, name, description, price ("11.11"), duration, features:{tier,highlights[]}, stripePriceId }]` — only the three paid tiers are returned (Freemium has no plan row; admin panel: `?all=true` shows every row). Ordered cheapest first |
| `POST /subscription/checkout` | `{ planId }` → `{ session, url }`. **Open `url` in the in-app browser / system browser.** When payment completes the server is notified by Stripe and the tier updates within seconds |
| `GET /subscription/current` | `{ subscription:{ planStatus, expirationDate, cancelAtPeriodEnd, plan{…} }, tier }`, or `404` if the member is on Freemium |
| `PATCH /subscription/cancel` | Cancels at the end of the paid period (access continues until `expirationDate`; `cancelAtPeriodEnd: true`) |

After returning from checkout, poll `GET /subscription/current` (or `GET /users/me` → `tier`) until it changes.
⚠️ Apple and Google require their own in-app purchase for digital subscriptions sold inside an iOS/Android app. Stripe checkout is fine for web, but confirm the store-policy plan with the client before submitting the apps.

---

## 13. Uploads and support content

**Upload a file** — `POST /media` (user), `multipart/form-data`, field name **`file`**. Allowed: images (not SVG), PDF, DOC/DOCX, audio. Max 20 MB.
Returns `{ media: { id, fileUrl, fileType, publicId, uploadedAt } }`. Use `media.fileUrl` as `profileImage`, in `POST /users/me/images`, or as the verification selfie.
`GET /media` lists my uploads · `GET /media/{id}` · `DELETE /media/{id}` removes the file.

| Feature | Endpoints |
|---|---|
| Complaints / support | `POST /complaint { subject, description }` · `GET /complaint/me` · `GET /complaint/{id}` · `PATCH /complaint/{id}` (edit my text) · `DELETE /complaint/{id}`. `status`: `Pending, In Progress, Resolved, Rejected` |
| Feedback | `POST /feedback { message }` |
| App review | `GET /app-review` (public, names only) · `GET /app-review/me` · `POST /app-review { rating 1-5, comment? }` · `PATCH /app-review/{id}` · `DELETE /app-review/{id}` |
| Blog | `GET /blog` (published posts, paginated) · `GET /blog/{slug}` |
| Static pages | `GET /content-page` (all active) · `GET /content-page/{type}` — types: `ABOUT_US, ONBOARDING_TEXT, ASTROLOGY_TOOLTIPS, TERMS_CONDITIONS, PRIVACY_POLICY` · `GET /terms` · `GET /privacy-policy` |

---

## 14. Reference lists

| | Values |
|---|---|
| `loveLanguages[]` | `WordsOfAffirmation, ActsOfService, ReceivingGifts, QualityTime, PhysicalTouch` |
| `relationshipType` | `Traditional, Modern` |
| `compatibilityFocus` | `LongTerm, Emotional, Physical, Spiritual, Empowerment, GenuineLove` |
| `zodiacPreference` / signs | `Aries, Taurus, Gemini, Cancer, Leo, Virgo, Libra, Scorpio, Sagittarius, Capricorn, Aquarius, Pisces` |
| `verificationStatus` | `UNVERIFIED, PENDING, APPROVED, REJECTED` |
| Signal `type` | `LIKE, SONG, WORD, REFLECTION` (`PROMPT_RESPONSE` is created by `/match/connect`) |
| Account `status` | `ACTIVE, SUSPENDED, BANNED` (suspended/banned → `403` on login, `403` on requests) |

### Handy client rules
1. On `401`: call refresh once → retry the request → otherwise log out. Serialise refreshes (one at a time) so the rotating refresh token isn't used twice.
2. Treat `404` for a person as "no longer available".
3. Send coordinates whenever you have them (place autocomplete at sign-up, device location for distance).
4. Never cache another member's profile for long — privacy settings and blocks can change.
5. Birth time makes the experience better (Rising sign, houses, exact Moon) — make it prominent in sign-up.

---

# Appendix — Admin panel API

Admin tokens come from `POST /admin/auth/login { email, password }` → `{ accessToken, refreshToken, admin:{id,fullName,email,role} }`;
`POST /admin/auth/refresh { refreshToken }` → `{ accessToken }`. Admin tokens cannot call member endpoints and vice-versa.
Roles: **ADMIN** (everything) · **EDITOR** (content) · **SUPPORT** (people & safety). The first admin is created with `POST /admin/auth/register` while no admin exists (or by the seed); after that only an ADMIN can add admins.

| Area | Endpoints | Roles |
|---|---|---|
| Admins | `GET/POST /admin`, `PATCH/DELETE /admin/{id}` · `GET /admin/me` · `POST /admin/me/change-password` (any admin) | ADMIN |
| Dashboard | `GET /dashboard/stats` (users, revenue, matches, `matchSuccessRate`, subscriptions, `safety`, …) | ADMIN, EDITOR, SUPPORT |
| Members | `GET /users?q=&status=&page=` · `GET /users/{id}` (back-office view) | all staff |
| Moderation | `GET /admin/moderation/reports?status=` · `PATCH /admin/moderation/reports/{id}` `{status, resolution?, userAction?: SUSPEND\|BAN\|REINSTATE}` · `PATCH /admin/moderation/users/{id}/status` `{status, reason?}` · `POST /admin/moderation/users/{id}/clear-content` `{bio?,profileImage?,photos?}` | ADMIN, SUPPORT |
| Verify emails (support/QA) | `POST /admin/moderation/verify-email` `{ emails: ["a@x.com", ...] }` → `{ verified, alreadyVerified, notFound }` | ADMIN, SUPPORT |
| Verification | `GET /admin/moderation/verifications` · `PATCH /admin/moderation/verifications/{id}` `{decision: APPROVED\|REJECTED, note?}` | ADMIN, SUPPORT |
| Support | `GET /complaint` · `PATCH /complaint/{id}/status` · `GET/DELETE /feedback[/{id}]` | ADMIN, SUPPORT |
| Subscriptions | `GET /subscription/all` (read) · plans: `POST /subscription-plan`, `POST /subscription-plan/{id}/sync-stripe`, `PATCH/DELETE /subscription-plan/{id}` | read: all staff · plans: ADMIN |
| Content | blog: `GET /blog/admin/list`, `POST /blog`, `PATCH/DELETE /blog/{id}` · pages: `POST /content-page`, `PATCH/DELETE /content-page/{type}`, `POST /terms`, `POST /privacy-policy` · catalogues: `POST/PATCH/DELETE /hobby`, `/interest`, `/social-activity` | ADMIN, EDITOR |
| Prompts | `GET/POST /admin/config/prompts` `{text, week, year}` · `PATCH/DELETE /admin/config/prompts/{id}` | ADMIN, EDITOR |
| Horoscope content | `GET/POST /updates`, `PATCH/DELETE /updates/{id}` | ADMIN, EDITOR |
| Broadcast | `POST /notification` `{title, message, targetType: ALL_USERS\|SUBSCRIPTION_TIER\|USER_TYPE, subscriptionTierId?, userType?, userIds?}` · `GET /notification` | ADMIN, EDITOR |
| Matching rules | `GET/PUT/DELETE /admin/config/matching` (weights, pair weights, `engagementWeight`, `poolSize`, …; live within 60 s) | ADMIN |
| Audit log | `GET /admin/audit-logs`, `GET /admin/audit-logs/{id}` (read-only) | ADMIN |
