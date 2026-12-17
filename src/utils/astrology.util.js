const validZodiacSigns = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
];

/**
 * Maps a given string to a valid Zodiac sign, if possible.
 * Returns null if no valid sign is found.
 */
export function mapToZodiac(sign) {
  if (!sign || typeof sign !== "string") return null;
  const found = validZodiacSigns.find((s) =>
    sign.toLowerCase().includes(s.toLowerCase())
  );
  return found || null;
}

/**
 * Validates the raw astrology data from OpenAI, ensuring signs are valid
 * and converting missing/invalid fields to null.
 */
export function validateAstroData(rawData) {
  if (!rawData || typeof rawData !== "object") {
    return null;
  }

  const parsePercentage = (val) => {
    const parsed = parseFloat(val);
    return isNaN(parsed) ? null : parsed;
  };

  return {
    sunSign: mapToZodiac(rawData.sunSign),
    moonSign: mapToZodiac(rawData.moonSign),
    risingSign: mapToZodiac(rawData.risingSign),
    venusSign: mapToZodiac(rawData.venusSign),
    marsSign: mapToZodiac(rawData.marsSign),
    sunSignPercentage: parsePercentage(rawData.sunSignPercentage),
    moonSignPercentage: parsePercentage(rawData.moonSignPercentage),
    risingSignPercentage: parsePercentage(rawData.risingSignPercentage),
    venusSignPercentage: parsePercentage(rawData.venusSignPercentage),
    marsSignPercentage: parsePercentage(rawData.marsSignPercentage),
    forMeToThrive: typeof rawData.forMeToThrive === "string" ? rawData.forMeToThrive : null,
    whatICanProvide: typeof rawData.whatICanProvide === "string" ? rawData.whatICanProvide : null,
  };
}
