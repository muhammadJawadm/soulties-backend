import pkg from "circular-natal-horoscope-js";
const { Origin, Horoscope } = pkg;

export const SIGNS = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];

/** Planets we persist for deep-dive tiers ("all planetary pathways"). */
export const PLANETS = [
  "sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto",
];

const normSign = (label) => {
  if (!label) return null;
  const found = SIGNS.find((s) => String(label).toLowerCase().includes(s.toLowerCase()));
  return found || null;
};

/** "14:30", "9:05", "9:05 PM" -> { hour, minute } | null */
export const parseTime = (time) => {
  if (!time || typeof time !== "string") return null;
  const m = time.trim().match(/^(\d{1,2}):(\d{2})(?:\s*([ap]m))?$/i);
  if (!m) return null;
  let hour = parseInt(m[1], 10);
  const minute = parseInt(m[2], 10);
  const mer = m[3]?.toLowerCase();
  if (mer === "pm" && hour < 12) hour += 12;
  if (mer === "am" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
};

const validCoords = (lat, lon) =>
  Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

/** Which house (1-12) an ecliptic longitude falls in, given houses[i].startLongitude. */
export const houseForLongitude = (houses, longitude) => {
  if (!Array.isArray(houses) || houses.length !== 12 || !Number.isFinite(longitude)) return null;
  const lon = ((longitude % 360) + 360) % 360;
  for (let i = 0; i < 12; i++) {
    const start = houses[i].startLongitude;
    const end = houses[(i + 1) % 12].startLongitude;
    const inside = start <= end ? lon >= start && lon < end : lon >= start || lon < end;
    if (inside) return houses[i].house;
  }
  return null;
};

/**
 * Deterministic natal chart. Never throws — returns { ok:false } on failure.
 *  - Sun sign needs only the date.
 *  - Moon sign is exact with a birth time; otherwise computed at noon and flagged approximate.
 *  - Rising sign / houses need BOTH a birth time and coordinates.
 * The library derives the timezone of the birthplace from latitude/longitude.
 */
export const calculateChart = ({ date, time = null, latitude = null, longitude = null }) => {
  try {
    const d = new Date(date);
    if (Number.isNaN(d.getTime())) return { ok: false, error: "invalid-date" };

    const t = parseTime(time);
    const lat = latitude === null || latitude === undefined ? NaN : Number(latitude);
    const lon = longitude === null || longitude === undefined ? NaN : Number(longitude);
    const hasCoordinates = validCoords(lat, lon);

    const origin = new Origin({
      // DOB is stored as a UTC calendar date: read UTC parts so the day never shifts with server timezone
      year: d.getUTCFullYear(),
      month: d.getUTCMonth(), // library months are 0-indexed
      date: d.getUTCDate(),
      hour: t ? t.hour : 12,
      minute: t ? t.minute : 0,
      latitude: hasCoordinates ? lat : 0,
      longitude: hasCoordinates ? lon : 0,
    });
    const horoscope = new Horoscope({ origin, houseSystem: "placidus", zodiac: "tropical" });
    const cb = horoscope.CelestialBodies;

    const hasBirthTime = Boolean(t);
    const exactAngles = hasBirthTime && hasCoordinates;

    const houses = exactAngles
      ? horoscope.Houses.map((h, i) => ({
          house: i + 1,
          sign: normSign(h.Sign?.label),
          startLongitude: h.ChartPosition.StartPosition.Ecliptic.DecimalDegrees,
        }))
      : null;

    const bodies = {};
    for (const name of PLANETS) {
      const b = cb[name];
      if (!b) continue;
      bodies[name] = {
        sign: normSign(b.Sign?.label),
        longitude: b.ChartPosition.Ecliptic.DecimalDegrees,
        retrograde: Boolean(b.isRetrograde),
        house: exactAngles ? b.House?.id ?? null : null,
      };
    }

    const placements = {
      sunSign: bodies.sun?.sign ?? null,
      moonSign: bodies.moon?.sign ?? null,
      risingSign: exactAngles ? normSign(horoscope.Ascendant?.Sign?.label) : null,
      venusSign: bodies.venus?.sign ?? null,
      marsSign: bodies.mars?.sign ?? null,
    };

    return {
      ok: true,
      placements,
      chart: {
        version: 1,
        hasBirthTime,
        hasCoordinates,
        moonApproximate: !hasBirthTime,
        ascendant: exactAngles
          ? {
              sign: placements.risingSign,
              longitude: horoscope.Ascendant.ChartPosition.Ecliptic.DecimalDegrees,
            }
          : null,
        midheaven: exactAngles ? { sign: normSign(horoscope.Midheaven?.Sign?.label) } : null,
        bodies,
        houses,
      },
    };
  } catch (error) {
    console.error("Error calculating chart:", error.message);
    return { ok: false, error: "calculation-failed" };
  }
};

/** Backwards-compatible helper used by the older /astrology/generate flow. */
export const calculateDeterministicPlacements = (date, time = null, latitude = null, longitude = null) => {
  const res = calculateChart({ date, time, latitude, longitude });
  if (!res.ok) {
    return { sunSign: null, moonSign: null, risingSign: null, venusSign: null, marsSign: null };
  }
  return res.placements;
};

/**
 * Current sky: sign + retrograde status of each planet "now" (geocentric — location independent
 * for signs and retrograde flags).
 */
export const calculateTransits = (now = new Date()) => {
  const res = calculateChart({
    date: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())),
    time: `${now.getUTCHours()}:${String(now.getUTCMinutes()).padStart(2, "0")}`,
    latitude: 0,
    longitude: 0,
  });
  if (!res.ok) return null;
  const planets = {};
  for (const [name, b] of Object.entries(res.chart.bodies)) {
    planets[name] = { sign: b.sign, retrograde: b.retrograde, longitude: b.longitude };
  }
  return {
    date: now.toISOString(),
    planets,
    retrogrades: Object.entries(planets).filter(([, v]) => v.retrograde).map(([k]) => k),
  };
};
