import compression from "compression";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { setupSwagger } from "./swagger.js";

const app = express();

// Middlewares
app.use(helmet());
app.use(cors());
app.use(compression());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan("dev"));

// Versioned API base path
const APP_VERSION = process.env.APP_VERSION || "1";
const BASE_PATH = `/v${APP_VERSION}/api`;

app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// Health check route
app.get(`${BASE_PATH}`, (_req, res) => {
  res.json({
    message: "API is up and running!",
    version: APP_VERSION,
  });
});

// Routes
import startAstrologyCrons from "./jobs/astrology.cron.js";
import auditlogsRoutes from "./routes/admin-audit-log.route.js";
import adminAuthRoutes from "./routes/admin.auth.routes.js";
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
import socialActivityRoutes from "./routes/social-activity.route.js";
import subscriptionPlanRoutes from "./routes/subscription-plan.route.js";
import subscriptionRoutes from "./routes/subscription.route.js";
import termsRoutes from "./routes/terms.route.js";
import updateRoutes from "./routes/update.route.js";
import userRoutes from "./routes/user.route.js";

app.use(`${BASE_PATH}/auth`, authRoutes);
app.use(`${BASE_PATH}/admin/auth`, adminAuthRoutes);
app.use(`${BASE_PATH}/admin`, adminRoutes);
app.use(`${BASE_PATH}/app-review`, appReviewRoutes);
app.use(`${BASE_PATH}/admin/audit-logs`, auditlogsRoutes);
app.use(`${BASE_PATH}/complaint`, complaintRoutes);
app.use(`${BASE_PATH}/social-activity`, socialActivityRoutes);
app.use(`${BASE_PATH}/astrology`, astrologyRoutes);
app.use(`${BASE_PATH}/media`, mediaRoutes);
app.use(`${BASE_PATH}/dashboard`, dashboardRoutes);
app.use(`${BASE_PATH}/chat`, chatRoutes);
app.use(`${BASE_PATH}/match`, matchRoutes);
app.use(`${BASE_PATH}/lifestyle`, lifestyleRoutes);
app.use(`${BASE_PATH}/energy-signal`, energySignalRoutes);
app.use(`${BASE_PATH}/privacy-settings`, privacySettingsRoutes);
app.use(`${BASE_PATH}/content-page`, contentPageRoutes);
app.use(`${BASE_PATH}/preferences`, preferencesRoutes);
app.use(`${BASE_PATH}/blog`, blogRoutes);
app.use(`${BASE_PATH}/privacy-policy`, privacyPolicy);
app.use(`${BASE_PATH}/interest`, interestRoutes);
app.use(`${BASE_PATH}/subscription`, subscriptionRoutes);
app.use(`${BASE_PATH}/notification`, notificationRoutes);
app.use(`${BASE_PATH}/feedback`, feedbackRoutes);
app.use(`${BASE_PATH}/terms`, termsRoutes);
app.use(`${BASE_PATH}/hobby`, hobbyRoutes);
app.use(`${BASE_PATH}/updates`, updateRoutes);
app.use(`${BASE_PATH}/subscription-plan`, subscriptionPlanRoutes);
app.use(`${BASE_PATH}/blog`, blogRoutes);
app.use(`${BASE_PATH}/users`, userRoutes);

// crone jobs
startAstrologyCrons();

// swagger
setupSwagger(app);

// Error handler
app.use((err, _req, res, _next) => {
  res.status(err.status || 500).json({
    error: err.message || "Internal Server Error",
  });
});

export default app;
