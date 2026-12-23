import crypto from "crypto";
import env from "../config/env.js";

/** Keyed hash of an OTP so a DB leak does not reveal live codes. */
export const hashOtp = (userId, purpose, code) =>
  crypto
    .createHmac("sha256", env.REFRESH_SECRET || env.JWT_SECRET || "dev-only")
    .update(`${userId}:${purpose}:${code}`)
    .digest("hex");
