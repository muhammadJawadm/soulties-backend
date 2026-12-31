import dotenv from "dotenv";

dotenv.config({ quiet: true });

/**
 * Central, validated configuration.
 * - Never falls back to a hard-coded secret.
 * - In production a missing required value stops the process at boot.
 * - In development/test it only warns, so local work stays easy.
 */

const clean = (v) =>
  typeof v === "string" ? v.split(/\s+#/)[0].trim().replace(/^["']|["']$/g, "") : v;
const str = (name, fallback = undefined) => {
  const v = clean(process.env[name]);
  return v === undefined || v === "" ? fallback : v;
};
const int = (name, fallback) => {
  const v = parseInt(str(name), 10);
  return Number.isFinite(v) ? v : fallback;
};
const bool = (name, fallback) => {
  const v = str(name);
  if (v === undefined) return fallback;
  return ["1", "true", "yes", "on"].includes(String(v).toLowerCase());
};

const NODE_ENV = (str("NODE_ENV", "development") || "development").toLowerCase();
const isProduction = NODE_ENV === "production";

export const env = {
  NODE_ENV,
  isProduction,
  PORT: int("PORT", 4000),
  APP_VERSION: str("APP_VERSION", "1"),
  APP_NAME: str("APP_NAME", "Soul Ties"),
  APP_URL: str("APP_URL"),
  FRONTEND_URL: str("FRONTEND_URL") || str("APP_URL"),
  TRUST_PROXY: int("TRUST_PROXY", 0),

  DATABASE_URL: str("DATABASE_URL"),

  JWT_SECRET: str("JWT_SECRET"),
  JWT_EXPIRES_IN: str("JWT_EXPIRES_IN", "1h"),
  REFRESH_SECRET: str("REFRESH_SECRET"),
  REFRESH_TOKEN_EXPIRES_DAYS: int("REFRESH_TOKEN_EXPIRES_DAYS", 30),
  ADMIN_REFRESH_EXPIRES: str("ADMIN_REFRESH_EXPIRES", "7d"),

  BCRYPT_ROUNDS: Math.min(Math.max(int("BCRYPT_ROUNDS", 11), 10), 14),

  OTP_LENGTH: Math.min(Math.max(int("OTP_LENGTH", 6), 4), 8),
  OTP_EXPIRES_IN_MINUTES: int("OTP_EXPIRES_IN_MINUTES", 10),
  OTP_MAX_ATTEMPTS: int("OTP_MAX_ATTEMPTS", 5),

  // Email (accepts the SMTP_* names as aliases)
  EMAIL_HOST: str("EMAIL_HOST") || str("SMTP_HOST"),
  EMAIL_PORT: int("EMAIL_PORT", int("SMTP_PORT", 587)),
  EMAIL_USER: str("EMAIL_USER") || str("SMTP_USER"),
  EMAIL_PASSWORD: str("EMAIL_PASSWORD") || str("SMTP_PASS"),
  EMAIL_FROM: str("EMAIL_FROM") || str("SMTP_FROM"),
  EMAIL_SECURE: (str("SECURITY", "") || "").toUpperCase() === "SSL",

  STRIPE_SECRET_KEY: str("STRIPE_SECRET_KEY"),
  STRIPE_WEBHOOK_SECRET: str("STRIPE_WEBHOOK_SECRET"),

  OPENAI_API_KEY: str("OPENAI_API_KEY"),
  OPENAI_MODEL: str("OPENAI_MODEL", "gpt-4o-mini"),

  // Chat message encryption at rest (AES-256-GCM). 32 bytes, base64 or hex.
  MESSAGE_ENCRYPTION_KEY: str("MESSAGE_ENCRYPTION_KEY"),

  // Matching / jobs
  MATCHES_PER_DAY: Math.min(Math.max(int("MATCHES_PER_DAY", 5), 3), 5),
  CRON_TIMEZONE: str("CRON_TIMEZONE", "UTC"),
  AI_CONCURRENCY: int("AI_CONCURRENCY", 3),

  // Safety
  REPORT_AUTO_SUSPEND_THRESHOLD: int("REPORT_AUTO_SUSPEND_THRESHOLD", 5),
  MIN_AGE: int("MIN_AGE", 18),

  ENABLE_SWAGGER: bool("ENABLE_SWAGGER", true),
  JSON_BODY_LIMIT: str("JSON_BODY_LIMIT", "1mb"),
  GEOCODER_USER_AGENT: str("GEOCODER_USER_AGENT", "SoulTiesBackend/1.0"),
};

const validEncryptionKey = (raw) => {
  const key = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  return key.length === 32;
};

/** Returns a list of problems (strings). */
export const validateEnv = (e = env) => {
  const problems = [];
  const required = ["DATABASE_URL", "JWT_SECRET", "REFRESH_SECRET"];
  for (const k of required) if (!e[k]) problems.push(`${k} is required`);
  if (e.JWT_SECRET && e.JWT_SECRET.length < 32)
    problems.push("JWT_SECRET must be at least 32 characters");
  if (e.REFRESH_SECRET && e.REFRESH_SECRET.length < 32)
    problems.push("REFRESH_SECRET must be at least 32 characters");
  if (e.JWT_SECRET && e.REFRESH_SECRET && e.JWT_SECRET === e.REFRESH_SECRET)
    problems.push("JWT_SECRET and REFRESH_SECRET must be different");
  if (e.isProduction && !e.MESSAGE_ENCRYPTION_KEY)
    problems.push("MESSAGE_ENCRYPTION_KEY is required in production");
  if (e.MESSAGE_ENCRYPTION_KEY && !validEncryptionKey(e.MESSAGE_ENCRYPTION_KEY))
    problems.push(
      "MESSAGE_ENCRYPTION_KEY must be exactly 32 bytes (64 hex characters or 44-character base64). " +
        "Generate one: node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\""
    );
  return problems;
};

export const warnings = (e = env) => {
  const w = [];
<<<<<<< HEAD
  if (!e.isProduction)
    w.push(`NODE_ENV is "${e.NODE_ENV}", not "production" — set NODE_ENV=production on a live server (stricter checks, no stack traces in errors)`);
=======
>>>>>>> fdfce3c040c6df5060a34afe99fe339126e28e6e
  if (!e.OPENAI_API_KEY || e.OPENAI_API_KEY.length < 20)
    w.push("OPENAI_API_KEY looks missing/placeholder — AI text features will use fallbacks");
  if (!e.EMAIL_HOST || !e.EMAIL_USER) w.push("Email is not configured — verification emails cannot be sent");
  if (!e.STRIPE_SECRET_KEY) w.push("STRIPE_SECRET_KEY missing — payments disabled");
  else if (!e.STRIPE_WEBHOOK_SECRET) w.push("STRIPE_WEBHOOK_SECRET missing — subscription webhooks will be rejected");
  if (!e.MESSAGE_ENCRYPTION_KEY) w.push("MESSAGE_ENCRYPTION_KEY missing — chat messages stored unencrypted");
  if (!e.FRONTEND_URL) w.push("FRONTEND_URL/APP_URL missing — Stripe redirect URLs will fail");
  return w;
};

/** Call once at boot (index.js). Exits in production when config is invalid. */
export const assertEnv = () => {
  const problems = validateEnv(env);
  if (problems.length) {
    const msg = `Invalid configuration:\n - ${problems.join("\n - ")}`;
    if (env.isProduction) {
      console.error(msg);
      process.exit(1);
    }
    console.warn(`[config] ${msg}`);
  }
  for (const w of warnings(env)) console.warn(`[config] ${w}`);
};

export default env;
