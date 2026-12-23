// Load environment variables from .env. This must be the first import:
// ES module imports are hoisted, so modules such as jobs/astrology.cron.js
// read process.env while they are being imported, before any code below runs.
import "dotenv/config";
import app from "./app.js";

const APP_VERSION = process.env.APP_VERSION || "1.0";
const PORT = process.env.PORT || 4000;

// Define base API path
const BASE_PATH = `/v${APP_VERSION}/api`;

app.listen(PORT, () => {
  console.log(
    `Server v${APP_VERSION} is running on http://localhost:${PORT}${BASE_PATH}`
  );
});
