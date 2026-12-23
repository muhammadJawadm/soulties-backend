/** Age in whole years on `now`. Uses UTC parts because DOB is stored as a UTC date. */
export const calculateAge = (dob, now = new Date()) => {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
  return age;
};

export const isAdult = (dob, minAge = 18, now = new Date()) => {
  const age = calculateAge(dob, now);
  return age !== null && age >= minAge;
};

/** Parses a date-of-birth string; returns Date or null. Rejects future/implausible dates. */
export const parseDob = (value, now = new Date()) => {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  if (d > now) return null;
  if (now.getUTCFullYear() - d.getUTCFullYear() > 120) return null;
  return d;
};
