import crypto from "crypto";
import env from "../config/env.js";

/** Cryptographically secure numeric OTP of `length` digits (leading zeros kept). */
export const generateOtp = (length = env.OTP_LENGTH) => {
  const max = 10 ** length;
  return String(crypto.randomInt(0, max)).padStart(length, "0");
};

export const sha256 = (value) =>
  crypto.createHash("sha256").update(String(value)).digest("hex");

/** Constant-time string comparison. */
export const safeEqual = (a, b) => {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
};

export const randomToken = (bytes = 48) => crypto.randomBytes(bytes).toString("hex");

// ---------------------------------------------------------------------------
// Chat message encryption at rest — AES-256-GCM.  Format: enc:v1:<iv>:<tag>:<ct>
// Legacy plaintext rows (no prefix) are returned unchanged, so rollout is safe.
// ---------------------------------------------------------------------------
const PREFIX = "enc:v1:";

const loadKey = (raw = env.MESSAGE_ENCRYPTION_KEY) => {
  if (!raw) return null;
  let key;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) key = Buffer.from(raw, "hex");
  else key = Buffer.from(raw, "base64");
  if (key.length !== 32)
    throw new Error("MESSAGE_ENCRYPTION_KEY must decode to exactly 32 bytes");
  return key;
};

export const encryptText = (plain, rawKey) => {
  const key = loadKey(rawKey);
  if (!key) return plain; // encryption not configured
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${ct.toString("base64")}`;
};

export const decryptText = (stored, rawKey) => {
  if (typeof stored !== "string" || !stored.startsWith(PREFIX)) return stored;
  const key = loadKey(rawKey);
  if (!key) return "[encrypted message]";
  try {
    const [iv, tag, ct] = stored.slice(PREFIX.length).split(":").map((p) => Buffer.from(p, "base64"));
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
  } catch {
    return "[unreadable message]";
  }
};
