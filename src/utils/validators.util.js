const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[1-9]\d{7,14}$/; // E.164-ish

export const isEmail = (v) => typeof v === "string" && v.length <= 254 && EMAIL_RE.test(v.trim());
export const normalizeEmail = (v) => (typeof v === "string" ? v.trim().toLowerCase() : v);

export const normalizePhone = (v) =>
  typeof v === "string" ? v.replace(/[\s\-().]/g, "") : v;
export const isPhone = (v) => typeof v === "string" && PHONE_RE.test(normalizePhone(v));

/** At least 8 chars, one letter and one number. Returns an error message or null. */
export const passwordError = (pw) => {
  if (typeof pw !== "string" || pw.length < 8) return "Password must be at least 8 characters";
  if (pw.length > 128) return "Password is too long";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw))
    return "Password must contain at least one letter and one number";
  return null;
};

export const isNonEmptyString = (v, max = 5000) =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max;

export const pick = (obj, keys) => {
  const out = {};
  for (const k of keys) if (obj && obj[k] !== undefined) out[k] = obj[k];
  return out;
};
