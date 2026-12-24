# Soul Ties — Backend API

Astrology-based dating app backend: deterministic birth-chart engine, tiered compatibility matching,
daily "magnetic pulls", mutual-signal chat unlock (encrypted, real-time), subscriptions, safety tooling
and a role-based admin API.

**Stack:** Node 20+ (ESM) · Express 5 · Prisma 6 · PostgreSQL · Socket.IO · Stripe · Firebase (social login + push) · Cloudinary · OpenAI (text only) · Twilio (SMS)

| Doc | What's in it |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How matching, tiers, chat unlock, jobs and security work; ML / GenAI readiness |
| [docs/MOBILE-QUICKSTART.md](docs/MOBILE-QUICKSTART.md) | **Give this to the mobile developers first** — short, screen-by-screen |
| [docs/API-GUIDE.md](docs/API-GUIDE.md) | **For mobile + admin-panel developers:** every endpoint, request, response and flow |
| [docs/DEPLOY-EC2.md](docs/DEPLOY-EC2.md) | Step-by-step: run it on one AWS EC2 instance with HTTPS |
| [docs/CLIENT-DECISIONS.md](docs/CLIENT-DECISIONS.md) | Product assumptions made, and the questions the client should confirm |
| Swagger | `GET /api-docs` (disabled in production unless `ENABLE_SWAGGER=true`) |

## Quick start

```bash
cp .env.example .env            # fill in DATABASE_URL, JWT_SECRET, REFRESH_SECRET at minimum
npm install                     # also runs `prisma generate`
npx prisma db push              # create/upgrade tables (see "Database" below)
npm run seed:essentials         # catalogues, the 3 paid tiers, first admin (if DEFAULT_ADMIN_* set)
npm run seed:content            # default Terms / Privacy / About / onboarding pages
npm run dev                     # http://localhost:4000/v1/api   (health: /v1/api/health)
```

Generate secrets: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
Chat key: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`

In **production** the process refuses to start if `DATABASE_URL`, `JWT_SECRET`, `REFRESH_SECRET`
(≥ 32 chars, different), or `MESSAGE_ENCRYPTION_KEY` is missing.
Missing optional integrations (email, OpenAI, Firebase, Stripe) only log a warning and degrade gracefully.

## Scripts

| | |
|---|---|
| `npm run dev` / `start` | nodemon / node |
| `npm run lint` · `npm run check` | ESLint · syntax gate |
| `npm run seed:essentials` | production-safe seed (idempotent) |
| `npm run pm2:start:prod` | PM2 (single instance; see Jobs) |

## Database

`prisma/schema.prisma` is the source of truth. This repository's original migration history was
incomplete (the live database was created with `prisma db push`), so:

* **Existing database:** `npx prisma db push` (or run
  `prisma/migrations/20261223000000_hardening_and_spec_gaps/migration.sql` — it was verified to turn the
  previous schema into the new one exactly). Back up first.
* **New database:** `npx prisma db push`.
* Optional clean-up later: baseline the migration history with `prisma migrate diff --from-empty`.

## Project layout

```
src/
  app.js, index.js            Express app / server bootstrap (graceful shutdown, sockets, cron)
  config/                     env (validated), matching rules, subscription tiers, firebase
  middlewares/                auth (user | admin+roles), verified-only, errors
  routes/  controllers/       HTTP layer (thin)
  services/                   match, connection (mutual unlock), astro, horoscope, tiers, otp, notify
  utils/                      scoring engine, chart calculator, crypto, visibility, validators, ...
  sockets/                    Socket.IO (real-time chat + match events)
  jobs/                       cron: horoscopes, daily pulls, cleanup, chart repair
docs/  prisma/  scripts/
```

## Operations notes

* **Jobs** (horoscopes at 00:00, daily pulls at 00:30, cleanup, chart repair) run inside the API process.
  They run inside the API process, so run a **single** instance.
* **Behind a proxy** (nginx / ALB) set `TRUST_PROXY=1` so the audit log records real client IPs, and terminate TLS there
  (chat is encrypted in transit by TLS and at rest by `MESSAGE_ENCRYPTION_KEY`).
* **Stripe:** point the webhook at `POST /v1/api/subscription/webhook` with events
  `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`,
  `invoice.payment_failed`. After `seed:essentials`, call `POST /subscription-plan/:id/sync-stripe` (admin) once per plan.
* **Back up `MESSAGE_ENCRYPTION_KEY`.** Without it stored messages are unreadable.
* **Rotate** any secret that has ever been shared or committed.
