# Product decisions to confirm with the client

The two client documents leave some behaviour open. To deliver a complete first version we made the choices below.
Every one is **configurable or isolated in one place**, so changing it later does not change the purpose of the app.

## A. Decisions already built (please confirm)

| # | Decision | Where to change |
|---|---|---|
| 1 | **Chat unlock = both members send each other an energy signal.** The existing "answer this week's prompt" flow counts as an energy signal, so both designs work together | `services/connection.service.js` |
| 2 | **3-5 pulls per day** (default 5), the same for every tier; tiers differ in *depth*, not quantity. Already-connected people and anyone shown in the last 7 days are skipped | `MATCHES_PER_DAY`, matching config |
| 3 | **Freemium sees** overall % + Sun/Moon/Rising scores. Alchemist adds Venus + details + AI insight; Luminary adds Mars, Sun↔Moon and Venus↔Mars chemistry, the other planets and orbit filters; Oracle adds house overlays | `config/tiers.config.js` |
| 4 | **Compatibility = 60 % astrology, 15 % love languages, 15 % shared interests, 10 % "needs fit"**; astrology = same-planet pairs + Sun↔Moon + Venus↔Mars, using sign angle + element harmony | admin: `PUT /admin/config/matching` |
| 5 | **Activity boost:** active members rank slightly higher (25 % weight) but never beat a much better match | `engagementWeight` |
| 6 | **Encrypted messaging = TLS + AES-256 at rest**, not end-to-end (E2E would block moderation/report review) | `utils/crypto.util.js` |
| 7 | **Age gate 18+** at signup and on profile edits | `MIN_AGE` |
| 8 | **Safety:** report → also blocks; `5` distinct reporters auto-suspend until an admin reviews; admins can suspend/ban/reinstate and remove bio/photos | `REPORT_AUTO_SUSPEND_THRESHOLD` |
| 9 | **"Verification" = selfie review** (member uploads a photo, support approves/rejects, a verified badge shows) | `VerificationRequest` |
| 10 | **Email codes:** 6 digits, 10 min, 5 attempts. Unverified members can browse but not signal or chat | `OTP_*` |
| 11 | **AI writes text only.** Placements, percentages and scores are always computed. Without an OpenAI key the app still works (deterministic horoscope text) | `utils/openai.util.js` |
| 12 | **Planetary retrograde reports** use real transits and show how each retrograde touches the member's own chart | `GET /astrology/events` |
| 13 | **Moon sign without birth time is approximate; Rising and houses need birth time + place.** The app should make birth time a required field | chart flags |

## B. Questions for the client (most urgent first)

**Needed now — they change what the mobile developers build**
1. **Chat unlock:** confirm "both members send an energy signal". Can a member decline a signal? Do unanswered signals expire (e.g. after 7 days)?
2. **Tiers and prices:** are Freemium + Cosmic Alchemist $11.11 + Luminary Lunar $22.22 + Divine Oracle $33.33 final? Monthly only, or also yearly? Any free trial? Exactly what does each tier unlock (our proposal is in section A, row 3)?
3. **Signup fields:** is birth **time** and birth **place** mandatory? What do we do for members who do not know their birth time (no Rising sign or houses)?
4. **Gender and preferences:** which gender options should the app offer, and is "interested in" (who I want to see) the only matching preference, or also relationship intent?
5. **Phone verification (SMS):** was in the functional document but is **not built** (no SMS provider). Phone numbers are stored and unique, and members verify by email. Does the client want SMS codes? (needs a paid provider such as Twilio)
6. **Daily matches:** 5 per day for everyone, or 3 free and 5 paid? Do unseen matches roll over to tomorrow?
7. **Payments in the app:** subscriptions are sold through Stripe. Apple and Google require in-app purchase for digital subscriptions — has the client planned for that (App Store / Play Store review risk)?
8. **Where Stripe returns the user** after paying: a web page or an app deep link (give us the scheme)?

**Needed before launch**
9. **Horoscopes:** AI-written text (built), a licensed astrology API, or human-written? Is there a budget for an API?
10. **Compatibility rules:** will a client-side astrologer review the weights (an admin screen exists)? Do they want exact-degree aspects with orbs instead of sign-based aspects?
11. **Verification badge:** selfie review (built), ID document, or both? Who reviews, and how fast?
12. **Moderation:** report categories, review time targets, the auto-suspend threshold (we default to 5 independent reports), and what a suspended member sees.
13. **Notifications:** which pushes can members switch off? Quiet hours?
14. **Legal:** privacy policy and terms text, data export policy, age confirmation wording (account deletion is built).
15. **Admin team:** who gets which role (ADMIN / EDITOR / SUPPORT)? Do they need more roles?
16. **KPIs:** definition of "match success rate" (today: connected ÷ matches started) and any other dashboard numbers.
17. **Machine learning:** expected at launch? We recommend launching rule-based, logging interactions from day one (done), and revisiting at around 5,000 active members.

## C. Not part of this release (by design)
Video/voice calls · image/voice messages · end-to-end encryption · ML recommender · multi-language content · web payments outside Stripe.
