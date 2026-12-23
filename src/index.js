// env.js loads .env itself, so configuration is ready before any other module reads it.
import http from "http";
import env, { assertEnv } from "./config/env.js";
import app, { BASE_PATH } from "./app.js";
import prisma from "./prisma/client.js";
import { initSockets } from "./sockets/index.js";
import startAstrologyCrons from "./jobs/astrology.cron.js";

assertEnv();

const server = http.createServer(app);
initSockets(server);
const jobs = startAstrologyCrons();

server.listen(env.PORT, () => {
  console.log(`Server v${env.APP_VERSION} is running on http://localhost:${env.PORT}${BASE_PATH} (${env.NODE_ENV})`);
});

// Graceful shutdown: stop accepting work, let in-flight requests finish, close the DB pool
let closing = false;
const shutdown = async (signal) => {
  if (closing) return;
  closing = true;
  console.log(`${signal} received, shutting down...`);
  jobs.forEach((j) => j.stop());
  server.close(async () => {
    await prisma.$disconnect().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => console.error("Unhandled rejection:", reason));
