import pkg from "circular-natal-horoscope-js";
const { Origin, Horoscope } = pkg;

/**
 * Calculates astrological placements deterministically using circular-natal-horoscope-js.
 * @param {string|Date} date - Date of birth (YYYY-MM-DD or Date object)
 * @param {string} time - Time of birth (HH:mm)
 * @param {number} latitude - Latitude of birth location
 * @param {number} longitude - Longitude of birth location
 * @returns {object} Deterministic signs for Sun, Moon, Rising, Venus, and Mars
 */
export const calculateDeterministicPlacements = (
  date,
  time = null,
  latitude = null,
  longitude = null,
) => {
  try {
    const d = new Date(date);
    const year = d.getFullYear();
    const month = d.getMonth();
    const day = d.getDate();

    let hour = 12;
    let minute = 0;

    if (time && time.includes(":")) {
      const parts = time.split(":");
      hour = parseInt(parts[0], 10);
      minute = parseInt(parts[1], 10);
    }

    const origin = new Origin({
      year,
      month,
      date: day,
      hour,
      minute,
      latitude: parseFloat(latitude) || 0,
      longitude: parseFloat(longitude) || 0,
    });

    const horoscope = new Horoscope({
      origin: origin,
      houseSystem: "placidus",
      zodiac: "tropical",
    });

    const sunSign = horoscope.CelestialBodies.sun.Sign.label;
    const moonSign = horoscope.CelestialBodies.moon.Sign.label;
    const venusSign = horoscope.CelestialBodies.venus.Sign.label;
    const marsSign = horoscope.CelestialBodies.mars.Sign.label;

    // Rising sign requires accurate time.
    let risingSign = null;
    if (time && latitude !== null && longitude !== null) {
      risingSign = horoscope.Ascendant.Sign.label;
    }

    return {
      sunSign,
      moonSign,
      risingSign,
      venusSign,
      marsSign,
    };
  } catch (error) {
    console.error("Error calculating deterministic placements:", error);
    return {
      sunSign: null,
      moonSign: null,
      risingSign: null,
      venusSign: null,
      marsSign: null,
    };
  }
};
