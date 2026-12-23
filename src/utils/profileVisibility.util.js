import { calculateAge } from "./age.util.js";

/**
 * The ONLY place that turns another user's data into something we send to a viewer.
 * Honors PrivacySettings and never exposes email, phone, exact DOB, birth time/place or
 * coordinates. Pass `connected: true` when the two users have mutually unlocked chat.
 *
 * `candidate` is a Prisma user with: profile, astrologicalProfile?, privacySettings?, Lifestyle?
 */
export const serializePublicProfile = (candidate, { connected = false, viewerIsSelf = false } = {}) => {
  const p = candidate.profile || {};
  const priv = candidate.privacySettings || {};
  const full = viewerIsSelf || connected || priv.profilePublic !== false;

  const out = {
    id: candidate.id,
    isVerified: candidate.verificationStatus === "APPROVED",
    profile: {
      fullName: p.fullName ?? null,
      age: calculateAge(p.dateOfBirth),
      gender: p.gender ?? null,
      profileImage: p.profileImage ?? null,
      energySignature: p.energySignature ?? null,
    },
  };

  if (!full) return { ...out, restricted: true };

  out.profile.bio = p.bio ?? null;
  out.profile.images = p.images ?? [];
  out.profile.zodiacPreference = p.zodiacPreference ?? null;
  if (priv.showLocation !== false || viewerIsSelf) out.profile.country = p.country ?? null;

  if (candidate.astrologicalProfile && (priv.showZodiac !== false || viewerIsSelf)) {
    const a = candidate.astrologicalProfile;
    out.astrologicalProfile = {
      sunSign: a.sunSign,
      moonSign: a.moonSign,
      risingSign: a.risingSign,
      venusSign: a.venusSign,
      marsSign: a.marsSign,
    };
  }

  const self = viewerIsSelf;
  out.lifestyle = {
    hobbies: priv.showHobbies !== false || self ? candidate.hobbies ?? candidate.Lifestyle?.hobbies ?? [] : [],
    interests: priv.showInterests !== false || self ? candidate.interests ?? candidate.Lifestyle?.interests ?? [] : [],
    activities: priv.showActivities !== false || self ? candidate.socialActivities ?? candidate.Lifestyle?.activities ?? [] : [],
  };
  return out;
};
