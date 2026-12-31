import { PrismaClient } from "@prisma/client";

// Queries are NOT logged by default: they contain member data (emails, messages metadata, birth details)
// and would end up in the server logs. Set PRISMA_LOG_QUERIES=true only while debugging.
const prisma = new PrismaClient({
  log: process.env.PRISMA_LOG_QUERIES === "true" ? ["query", "warn", "error"] : ["warn", "error"],
});

export default prisma;
