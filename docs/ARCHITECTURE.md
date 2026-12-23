# Architecture

## 1. The product loop

```
register → verify email/phone → chart computed (Sun/Moon/Rising/Venus/Mars + all planets + houses)
   → every day: 3-5 "magnetic pulls" (best astrological matches, active members shine brighter)
   → send an energy signal (song / word / reflection / weekly-prompt answer)
   → the other person signals back  ⇒  chat unlocks instantly (both signals become the first messages)
   → encrypted real-time chat · block / report · push notifications
```

## 2. Astrology data: where it comes from

| Data | Source | Notes |
|---|---|---|
| Sun, Moon, Rising, Venus, Mars, all planets, houses, retrogrades | `circular-natal-horoscope-js` (open-source ephemeris) | Deterministic. Needs date; Rising/houses also need birth **time + coordinates** |
| Birth coordinates | App sends `birthLatitude/birthLongitude` (preferred) or we geocode `locationOfBirth` (OpenStreetMap Nominatim) | The library derives the birthplace timezone from the coordinates |
| Compatibility rules | `src/config/matching.config.js` + admin override | No proprietary dataset needed; an astrologer tunes weights live |
| Narrative text (thrive/provide, horoscopes, match insight) | OpenAI | **Text only.** The model never chooses placements, percentages or scores. Falls back to deterministic text if unavailable |
| Current sky / retrogrades | same library, computed for "now" | Feeds horoscopes and `GET /astrology/events` |

An external astrology API can be swapped in behind `services/astro.service.js` and `services/horoscope.service.js`
without touching matching.

## 3. Matching

`utils/matchScoring.util.js` is a **pure function** (no database): `scoreMatch(personA, personB, config) → { score, breakdown }`.

```
overall = weighted blend of
  astro (60)         sun-sun 18 · moon-moon 14 · rising 10 · venus 8 · mars 4 · sun↔moon 10 · venus↔mars 10
                     each pair = 65 % sign-angle (trine/sextile/…) + 35 % element harmony
  love languages (15) · shared hobbies/interests/activities (15) · needs-fit text overlap (10)
```

Missing data never penalises: a pair without a Rising sign is dropped and the remaining weights renormalise.
All weights live in `AppConfig('matching')` and are editable at runtime (`PUT /admin/config/matching`, ADMIN role,
validated, audited, live within 60 s).

**Pool → daily pulls**

1. `refreshPool(user)` — SQL pre-filters (not blocked either way, ACTIVE, onboarded, age range both ways,
   gender interest both ways), distance only when both members share coordinates, then scores up to
   `candidateLimit` (2000) most-recently-active candidates and stores the top 50 (`CompatibilitySuggestion`).
2. `getTodaysPulls(user)` — picks `MATCHES_PER_DAY` (3-5) for today (`DailyPull`, unique per day).
   `adjusted = score × (1 − w + w × activity)` — compatibility stays the truth, activity only re-orders who is
   *highlighted*. People shown in the last 7 days and already-connected people are skipped.
3. Cron (00:30) pre-builds pulls for members active in the last 7 days and pushes "your connections are ready";
   everyone else is computed lazily on their next visit.

## 4. Subscription tiers (enforced server-side)

`config/tiers.config.js` — the API never returns data a tier has not unlocked, and reports `lockedFeatures` so the app can show an upgrade prompt.

| Tier | Price | Sees |
|---|---|---|
| Freemium | free | overall % + Sun, Moon, Rising scores |
| Cosmic Alchemist | $11.11 | + Venus, love-language / interest details, AI insight |
| Luminary Lunar | $22.22 | + Mars, Sun↔Moon & Venus↔Mars chemistry, Mercury–Pluto "pathways", astro filter (`?focus=moon`) |
| Divine Oracle | $33.33 | + house overlays (karmic / destiny houses 5, 7, 8, 12) |

A subscription grants a tier only while `planStatus = ACTIVE` and not past `expirationDate`; cancel-at-period-end keeps access until the period ends.

## 5. Chat unlock & real-time

* `services/connection.service.js` owns the rule: both members have an `EnergySignal` toward each other ⇒ both `Match` rows become `CONNECTED`.
  `POST /chat` returns 403 otherwise. Blocked pairs and suspended accounts are refused.
* Messages are AES-256-GCM encrypted at rest (`enc:v1:` prefix; old plaintext rows still read fine). This is transport (TLS) + at-rest encryption,
  **not** end-to-end — end-to-end would prevent moderation and report review.
* Socket.IO (`/socket.io`, `auth: { token }`): `message:new`, `match:connected`. Sending always goes through `POST /chat`.

## 6. Security model

* Two token types: **member** (`userId`, `tv` version) and **admin** (`adminId`; role read from the database on every request).
  `authenticateUser`, `authenticateAdmin(ROLES.X)`; a member token can never reach an admin route and vice-versa.
  New routes must use one of these middlewares unless they are deliberately public.
* Roles: `ADMIN` (everything), `EDITOR` (content, prompts, notifications), `SUPPORT` (reports, complaints, verification, users). Admin registration is closed after the first admin.
* Passwords: bcrypt (`BCRYPT_ROUNDS`), policy enforced. Refresh tokens: random, **hashed at rest**, rotated, one per device.
  Password change/reset or "log out everywhere" bumps `tokenVersion` and revokes all access tokens.
* One-time codes: `crypto.randomInt`, keyed-hash stored, expiry, single use, 5 attempts, resend cooldown; every flow answers identically whether or not the account exists.
* Privacy: `serializePublicProfile` is the single place other members' data is shaped — never email, phone, exact birth date/time/place or coordinates; honours `PrivacySettings`.
* helmet; CORS open to all origins (testing phase — restrict before a public launch); 1 MB body limit; no stack traces or internals in production errors.

## 7. Jobs (`src/jobs/astrology.cron.js`)

| Schedule | Job |
|---|---|
| 00:00 daily / Sun / 1st | horoscopes (grounded in real transits; idempotent per period; bounded AI concurrency; skips dormant members) |
| 00:30 daily | daily pulls + push |
| 03:00 daily | clean expired tokens / codes / old pulls |
| every 30 min | back-fill missing charts (e.g. geocoder was down) |

## 8. Is this ready for ML / GenAI later? — Yes, as extension points (not a rebuild)

| Need | Where it plugs in today |
|---|---|
| Learn from behaviour | `UserEvent` already logs pulls shown, profile reveals, signals, connections, messages, blocks, reports (append-only, indexed). After a few thousand active members, train a re-ranker offline |
| Better ranking | Add a model score next to `adjustedScore()` in `services/match.service.js › selectTodaysPulls`. `scoreMatch` stays the explainable base; ML only re-orders |
| Embeddings / similarity | Add a `vector` column (pgvector) on `UserProfile`; use it to pre-select candidates in `refreshPool` instead of "most recently active 2000" |
| Experiments | `AppConfig` already stores versioned rule sets; add a bucket key per user to A/B two configs |
| More / richer GenAI | All model calls are isolated in `utils/openai.util.js` and `services/horoscope.service.js` (single client, timeouts, retries, JSON validation, fallbacks, failure cooldown). Add prompt versioning + cost logging there |
| Scale-out | Replace in-process cron with a queue (BullMQ / pg-boss): the jobs are already idempotent functions |

What is deliberately **not** built yet: an ML recommender, embeddings, A/B bucketing, a job queue — each needs real usage data or infrastructure decisions first.

## 9. Limits to know about

* Matching scans up to 2000 candidates per refresh (O(N) per member). Fine into the tens of thousands of members; beyond that add the embedding pre-filter above.
* Geocoding uses Nominatim (1 request/second, fair-use). For high signup volume use the app's own place-autocomplete (send coordinates) or swap in a paid geocoder in `utils/geo.util.js`.
* Without a birth time the Moon sign is approximate and Rising/houses are unavailable (flagged in the chart as `moonApproximate`, `hasBirthTime`).
* Sign-based compatibility is the documented MVP method; real-degree aspect/orb analysis can replace `signHarmony` using the stored ecliptic longitudes.
