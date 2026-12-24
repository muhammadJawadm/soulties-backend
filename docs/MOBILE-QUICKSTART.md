# Soul Ties API — Mobile Quick Start

The short version. Full details (every field, every endpoint): `API-GUIDE.md`.

**Base URL:** `https://<host>/v1/api`  ·  **Format:** JSON  ·  **Auth header:** `Authorization: Bearer <accessToken>`

Every response looks like:
```json
{ "success": true,  "message": "…", "data": { } }
{ "success": false, "message": "…", "errors": [ { "field": "email", "message": "…" } ] }
```
Lists add `"meta": { "page", "limit", "total", "totalPages" }` (use `?page=1&limit=20`).

| Code | What to do |
|---|---|
| 400 | Show `errors[].message` next to the field |
| 401 | Token expired → refresh once, retry; if it fails → login screen |
| 403 | Email not verified (`data.requiresVerification`), account suspended, or a premium-only feature |
| 404 | Not found — **also means "blocked / removed person"**, show "not available" |
| 409 | Already done (already signalled, already reported…) |

---

## 1. Tokens — read this first
* Login/register give you `accessToken` + `refreshToken`. Keep both in Keychain / Keystore.
* When a request returns `401`: `POST /auth/refresh { "refreshToken": "…" }` → you get a **new pair**.
  **The old refresh token dies immediately — always save the new one**, and only run one refresh at a time.
* Logout: `POST /auth/logout { refreshToken }` (this device) or `POST /auth/logout-all`. Also call `DELETE /users/me/devices` to stop pushes.

## 2. Screens → API calls

### Sign up and login
| Step | Call |
|---|---|
| Is email free? | `POST /auth/check-email { email }` → `data.isUnique` |
| Create account | `POST /auth/register` (below) → `201`, returns tokens |
| Enter 6-digit code (arrives by email) | `POST /auth/verify { email, code }` · resend: `POST /auth/verify/resend { email }` |
| Login | `POST /auth/login { identifier, password }` (`identifier` = email or phone). `403 requiresVerification` → show the code screen |
| Google / Apple | sign in with Firebase, then `POST /auth/social-login { idToken }`. If `data.user.isOnboarded` is `false` → onboarding screens → `POST /auth/complete-onboarding` |
| Forgot password | `POST /auth/password/request { email }` → `POST /auth/password/reset { email, code, newPassword }` |

```json
POST /auth/register
{
  "email": "sam@example.com", "password": "Passw0rd123",        // 8+ chars, letter + number
  "fullName": "Sam Rivera", "gender": "Male",
  "dateOfBirth": "1994-05-30",                                    // must be 18+
  "timeOfBirth": "14:30",                                         // HH:mm, 24h  (needed for Rising sign)
  "locationOfBirth": "London, UK",
  "birthLatitude": 51.5074, "birthLongitude": -0.1278,            // from place autocomplete — strongly recommended
  "hobbies": ["<id>"], "interests": ["<id>"], "socialActivities": ["<id>"]   // optional, ids from the lists below
}
```
Until the email is verified the member can't signal or chat.

### Pickers (public lists, `data` is an array of `{ id, name }`)
`GET /hobby` · `GET /interest` · `GET /social-activity`

### Home — today's matches
`GET /match` → 3-5 cards, the same all day, a new set each day.
```json
{ "id": "…", "percentage": 78,
  "orbit": { "normalizedX": -2.88, "normalizedY": -1.8, "radius": 3.4 },     // where to draw the orb
  "isBlurred": true,                                                        // blur the photo
  "tier": "FREE",
  "breakdown": { "overall": 78, "sun": 90, "moon": 70, "rising": 64 },
  "lockedFeatures": ["venus","mars","details"],                              // show 🔒 / upgrade prompt for these
  "suggestedUser": { "id": "…", "profile": { "fullName": "Alex", "age": 29, "profileImage": "…" },
                     "astrologicalProfile": { "sunSign": "Leo", "moonSign": "Pisces" } } }
```
Open a person: `GET /match/reveal/{userId}` (full profile + this week's question) or `GET /match/{id}` (compatibility detail + text insight).

### Reach out → chat
1. This week's question: `GET /weekly-prompt/current` → `data.text`.
2. Make the first move — either:
   * `POST /energy-signal { receiverId, type, content }` — `type`: `SONG`, `WORD`, `REFLECTION` (content required) or `LIKE`
   * `POST /match/connect { targetUserId, response }` — answer the weekly question
3. Response has `connected`. **`true` = the other person already reached out → chat is open → show "It's a match!".** `false` = waiting for them.
4. **Chat only works after both people have signalled each other.** Both signals become the first two messages.

### Inbox and chat
| | |
|---|---|
| Inbox | `GET /chat/conversations` → `[{ user, lastMessage, unreadCount }]` |
| Open a conversation | `GET /chat/{userId}?limit=50` (oldest → newest; older pages with `&before=<timestamp>`) — marks them read |
| Send | `POST /chat { receiverId, message }` (≤2000 chars) |
| Delete my message | `DELETE /chat/{messageId}` |
| Signals I received | `GET /energy-signal` |

**Real-time (Socket.IO):**
```js
const socket = io("https://<host>", { path: "/socket.io", auth: { token: accessToken }, transports: ["websocket"] });
socket.on("message:new", msg => {});                    // same object POST /chat returns
socket.on("match:connected", ({ userId }) => {});       // chat just unlocked with userId
socket.on("connect_error", () => {});                   // "unauthorized" → refresh token, reconnect
```
Reconnect with the new token after every token refresh. Sending is always `POST /chat`.

### Horoscope and astrology
`GET /updates/me?frequency=DAILY` (also `WEEKLY`, `MONTHLY`) · `GET /astrology/profile` (my signs) · `GET /astrology/events` (retrogrades and what they mean for me).

### My profile and settings
| | |
|---|---|
| View / edit | `GET /users/me` · `PATCH /users/me` (only send what changed). Changing birth data → response has `astroRefreshing: true`, reload in a few seconds |
| Upload a photo | `POST /media` (multipart, field **`file`**) → the response has `media.fileUrl` (top level, not under `data`), then `POST /users/me/images { url, isPrimary }` (max 9) or `PATCH /users/me { profileImage }` |
| Matching filters | `GET/PATCH /preferences/me` → `minAge, maxAge, maxDistance, interestedIn[]`, love languages |
| Privacy | `GET/PATCH /privacy-settings/me` → `profilePublic, showLocation, showZodiac, …` |
| Verified badge | `POST /users/me/verification { imageUrl }` (selfie) · `GET /users/me/verification` |
| Change password | `POST /users/me/change-password` → returns **new tokens**, save them |
| Delete account | `DELETE /users/me { password }` |
| Send location | `PATCH /users/me { latitude, longitude }` (enables distance filtering) |

### Safety
`POST /safety/block { userId }` · `DELETE /safety/block/{userId}` · `GET /safety/blocked` ·
`GET /safety/report-reasons` · `POST /safety/report { userId, reason, details }` (also blocks them).

### Notifications
* List: `GET /notification/me` (`meta.unread` = badge) · `PATCH /notification/me/{id}/read` · `PATCH /notification/me/read-all`
* Push: after login send the FCM token: `POST /users/me/devices { token, platform: "ios" | "android" }`

| `data.event` in the push | Open |
|---|---|
| `energy_signal` | signals inbox |
| `new_match` | chat with `data.userId` |
| `new_message` | chat with `data.fromUserId` |
| `daily_pulls` | home |
| `daily_horoscope` | horoscope |
| `verification`, `content_removed`, `subscription_active`, `payment_failed`, `admin_notification` | info only |

### Premium tiers
Tiers: `FREE` → `COSMIC_ALCHEMIST` ($11.11) → `LUMINARY_LUNAR` ($22.22) → `DIVINE_ORACLE` ($33.33).
The server only sends what the member's tier allows; `lockedFeatures` tells you what to lock. Your tier is in `GET /users/me` → `tier`.

| | |
|---|---|
| Plans | `GET /subscription-plan` |
| Buy | `POST /subscription/checkout { planId }` → open `data.url` in an in-app browser |
| After paying | poll `GET /subscription/current` (or `GET /users/me`) until `tier` changes (takes a few seconds). `404` = still free |
| Cancel | `PATCH /subscription/cancel` (stays active until the paid period ends) |

⚠️ App Store / Play Store require their own in-app purchase for subscriptions sold inside the app. Confirm the store plan with the client before relying on Stripe checkout.

### Help and content
`POST /complaint { subject, description }` · `POST /feedback { message }` · `POST /app-review { rating 1-5, comment }` ·
`GET /terms` · `GET /privacy-policy` · `GET /content-page/ABOUT_US` (`ONBOARDING_TEXT`, `ASTROLOGY_TOOLTIPS`) · `GET /blog`

---

## 3. Rules that save you time
1. **Always send birth time (`HH:mm`) and coordinates** at sign-up. Without them there's no Rising sign or houses (those fields come back `null` — handle it).
2. A number in `breakdown` can be `null` (missing data). Don't show 0%.
3. Never cache another member's profile for long — privacy settings and blocks change.
4. Dates are ISO-8601 UTC. Ids are UUID strings.
5. Matches need several verified members to exist. With only a few test accounts the home screen can be empty — build an empty state.
6. Message and signal text is plain text; the server encrypts it at rest.
7. Max 30 signals per member per day (`429`).
8. Test accounts: register 3-4 members (email codes are real emails), signal each other, and you can test the whole flow.
