import compression from "compression";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import env from "./config/env.js";
import prisma from "./prisma/client.js";
import { setupSwagger } from "./swagger.js";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware.js";
import { stripeWebhook } from "./controllers/subscription.controller.js";

import auditlogsRoutes from "./routes/admin-audit-log.route.js";
import adminAuthRoutes from "./routes/admin.auth.routes.js";
import adminConfigRoutes from "./routes/admin-config.route.js";
import adminModerationRoutes from "./routes/admin-moderation.route.js";
import adminRoutes from "./routes/admin.route.js";
import appReviewRoutes from "./routes/app-review.route.js";
import astrologyRoutes from "./routes/astrology.route.js";
import authRoutes from "./routes/auth.routes.js";
import blogRoutes from "./routes/blog.route.js";
import chatRoutes from "./routes/chat.route.js";
import complaintRoutes from "./routes/complaint.route.js";
import contentPageRoutes from "./routes/content-page.route.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import energySignalRoutes from "./routes/energy-signal.route.js";
import feedbackRoutes from "./routes/feedback.route.js";
import hobbyRoutes from "./routes/hobby.route.js";
import interestRoutes from "./routes/interest.route.js";
import lifestyleRoutes from "./routes/lifestyle.route.js";
import matchRoutes from "./routes/match.route.js";
import mediaRoutes from "./routes/media.route.js";
import notificationRoutes from "./routes/notification.route.js";
import preferencesRoutes from "./routes/preferences.route.js";
import privacyPolicy from "./routes/privacy-policy.route.js";
import privacySettingsRoutes from "./routes/privacy-settings.route.js";
import safetyRoutes from "./routes/safety.route.js";
import socialActivityRoutes from "./routes/social-activity.route.js";
import subscriptionPlanRoutes from "./routes/subscription-plan.route.js";
import subscriptionRoutes from "./routes/subscription.route.js";
import termsRoutes from "./routes/terms.route.js";
import updateRoutes from "./routes/update.route.js";
import userRoutes from "./routes/user.route.js";
import weeklyPromptRoutes from "./routes/weekly-prompt.route.js";

const app = express();
app.disable("x-powered-by");
if (env.TRUST_PROXY) app.set("trust proxy", env.TRUST_PROXY);

// Versioned API base path
const BASE_PATH = `/v${env.APP_VERSION}/api`;

// ---- Core middleware --------------------------------------------------------
app.use(helmet());
app.use(cors()); // any origin is allowed (testing phase)
app.use(compression());
app.use(morgan(env.isProduction ? "combined" : "dev"));

// Stripe needs the UNPARSED body to verify its signature, so this route must be registered
// before express.json().
app.post(`${BASE_PATH}/subscription/webhook`, express.raw({ type: "application/json" }), stripeWebhook);

app.use(express.json({ limit: env.JSON_BODY_LIMIT }));
app.use(express.urlencoded({ extended: true, limit: env.JSON_BODY_LIMIT }));

// ---- Health -------------------------------------------------------------------
app.get(BASE_PATH, (_req, res) => {
  res.json({ message: "API is up and running!", version: env.APP_VERSION });
});
app.get(`${BASE_PATH}/health`, async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", database: "up", uptime: Math.round(process.uptime()) });
  } catch {
    res.status(503).json({ status: "degraded", database: "down" });
  }
});

// ---- Routes -------------------------------------------------------------------
app.use(`${BASE_PATH}/auth`, authRoutes);
// More specific /admin/* mounts must come before the generic /admin router
app.use(`${BASE_PATH}/admin/auth`, adminAuthRoutes);
app.use(`${BASE_PATH}/admin/audit-logs`, auditlogsRoutes);
app.use(`${BASE_PATH}/admin/moderation`, adminModerationRoutes);
app.use(`${BASE_PATH}/admin/config`, adminConfigRoutes);
app.use(`${BASE_PATH}/admin`, adminRoutes);

app.use(`${BASE_PATH}/users`, userRoutes);
app.use(`${BASE_PATH}/match`, matchRoutes);
app.use(`${BASE_PATH}/energy-signal`, energySignalRoutes);
app.use(`${BASE_PATH}/chat`, chatRoutes);
app.use(`${BASE_PATH}/safety`, safetyRoutes);
app.use(`${BASE_PATH}/astrology`, astrologyRoutes);
app.use(`${BASE_PATH}/updates`, updateRoutes);
app.use(`${BASE_PATH}/notification`, notificationRoutes);
app.use(`${BASE_PATH}/preferences`, preferencesRoutes);
app.use(`${BASE_PATH}/privacy-settings`, privacySettingsRoutes);
app.use(`${BASE_PATH}/lifestyle`, lifestyleRoutes);
app.use(`${BASE_PATH}/hobby`, hobbyRoutes);
app.use(`${BASE_PATH}/interest`, interestRoutes);
app.use(`${BASE_PATH}/social-activity`, socialActivityRoutes);
app.use(`${BASE_PATH}/weekly-prompt`, weeklyPromptRoutes);
app.use(`${BASE_PATH}/subscription`, subscriptionRoutes);
app.use(`${BASE_PATH}/subscription-plan`, subscriptionPlanRoutes);
app.use(`${BASE_PATH}/media`, mediaRoutes);
app.use(`${BASE_PATH}/complaint`, complaintRoutes);
app.use(`${BASE_PATH}/feedback`, feedbackRoutes);
app.use(`${BASE_PATH}/app-review`, appReviewRoutes);
app.use(`${BASE_PATH}/blog`, blogRoutes);
app.use(`${BASE_PATH}/content-page`, contentPageRoutes);
app.use(`${BASE_PATH}/privacy-policy`, privacyPolicy);
app.use(`${BASE_PATH}/terms`, termsRoutes);
app.use(`${BASE_PATH}/dashboard`, dashboardRoutes);

if (env.ENABLE_SWAGGER) setupSwagger(app);

app.use(notFoundHandler);
app.use(errorHandler);

export { BASE_PATH };
export default app;
