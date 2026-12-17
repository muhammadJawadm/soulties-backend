import dotenv from "dotenv";
import app from "./app.js";

// Load environment variables from .env
dotenv.config();

const APP_VERSION = process.env.APP_VERSION || "1.0";
const PORT = process.env.PORT || 4000;

// Define base API path
const BASE_PATH = `/v${APP_VERSION}/api`;

app.listen(PORT, () => {
  console.log(
    `Server v${APP_VERSION} is running on http://localhost:${PORT}${BASE_PATH}`
  );
});
