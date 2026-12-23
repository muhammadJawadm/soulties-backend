import env from "../config/env.js";

export const notFoundHandler = (req, res) =>
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.path}` });

/* eslint-disable no-unused-vars */
export const errorHandler = (err, req, res, next) => {
  // Body-parser / JSON problems are the client's fault
  if (err.type === "entity.parse.failed")
    return res.status(400).json({ success: false, message: "Invalid JSON body" });
  if (err.type === "entity.too.large")
    return res.status(413).json({ success: false, message: "Request body too large" });

  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error("Unhandled error:", err);
  res.status(status).json({
    success: false,
    // Never leak internals for 5xx in production
    message: status >= 500 && env.isProduction ? "Internal Server Error" : err.message || "Internal Server Error",
    stack: env.NODE_ENV === "development" && status >= 500 ? err.stack : undefined,
  });
};
