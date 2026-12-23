import env from "../config/env.js";

/** Great-circle distance in km. */
export const haversineKm = (lat1, lon1, lat2, lon2) => {
  const vals = [lat1, lon1, lat2, lon2];
  if (vals.some((v) => typeof v !== "number" || !Number.isFinite(v))) return null;
  const R = 6371;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const cache = new Map();
let lastCall = 0;

/**
 * Resolves a free-text place to coordinates (OpenStreetMap Nominatim).
 * Never throws; returns null on any failure. Polite: results cached, calls spaced >=1.1s apart
 * as required by Nominatim's usage policy. For high volume swap in a paid geocoder here.
 */
export const geocodePlace = async (query) => {
  const q = String(query || "").trim().toLowerCase();
  if (q.length < 2) return null;
  if (cache.has(q)) return cache.get(q);

  try {
    const wait = lastCall + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall = Date.now();

    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": env.GEOCODER_USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const rows = await res.json();
    const hit = rows?.[0];
    const result = hit
      ? { latitude: parseFloat(hit.lat), longitude: parseFloat(hit.lon), displayName: hit.display_name }
      : null;
    if (result && Number.isFinite(result.latitude) && Number.isFinite(result.longitude)) {
      cache.set(q, result);
      if (cache.size > 2000) cache.delete(cache.keys().next().value);
      return result;
    }
    return null;
  } catch (err) {
    console.warn("[geocode] failed:", err.message);
    return null;
  }
};
