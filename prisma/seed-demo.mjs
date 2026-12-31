/**
 * DEMO DATA for showing the app to the client: realistic members (default 60: 30 Pakistan, 30 United States).
 *
 *   DEMO_PASSWORD='SomethingStrong1' node prisma/seed-demo.mjs            create the demo members (safe to re-run)
 *   DEMO_PASSWORD='...' node prisma/seed-demo.mjs --for tester@gmail.com  ALSO give that real test account a
 *                                                                          ready-made inbox: 2 conversations + 3 incoming signals
 *   node prisma/seed-demo.mjs --remove                                     delete every demo member (one command, before launch)
 *   --per-country 50                                                       members per country (10-90, default 30 => 60 members)
 *   add --allow-production if NODE_ENV=production
 *
 * Everything here is fictional:
 *   - emails end with @demo.soulties.test (a reserved domain: it can never receive mail or belong to a real person)
 *   - photos come from randomuser.me / picsum.photos (public placeholder services; pass --photos initials for plain avatars)
 *   - Sun / Moon / Rising / Venus / Mars are CALCULATED from each member's birth data by the same chart engine the app
 *     uses, so the matching percentages you see are genuine algorithm output.
 */
import "dotenv/config";

// The demo must never call OpenAI (cost + nothing to gain): disable it before the app code loads.
process.env.OPENAI_API_KEY = "";

import { PrismaClient } from "@prisma/client";

const DEMO_DOMAIN = "demo.soulties.test";
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);

const prisma = new PrismaClient({ log: ["error"] });

// ---------------------------------------------------------------------------------------------------------------
// deterministic randomness: the same 60 people every time
// ---------------------------------------------------------------------------------------------------------------
const mulberry32 = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rand = mulberry32(20261231);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const chance = (p) => rand() < p;
const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sample = (arr, n) => shuffle(arr).slice(0, n);

// ---------------------------------------------------------------------------------------------------------------
// reference data
// ---------------------------------------------------------------------------------------------------------------
const PK_CITIES = [
  ["Karachi", 24.8607, 67.0011, 6], ["Lahore", 31.5204, 74.3587, 6], ["Islamabad", 33.6844, 73.0479, 5],
  ["Rawalpindi", 33.5651, 73.0169, 3], ["Faisalabad", 31.4504, 73.135, 2], ["Multan", 30.1575, 71.5249, 2],
  ["Peshawar", 34.0151, 71.5249, 2], ["Hyderabad", 25.396, 68.3578, 1], ["Sialkot", 32.4945, 74.5229, 1], ["Quetta", 30.1798, 66.975, 1],
];
const US_CITIES = [
  ["New York, NY", 40.7128, -74.006, 4], ["Los Angeles, CA", 34.0522, -118.2437, 3], ["Chicago, IL", 41.8781, -87.6298, 3],
  ["Houston, TX", 29.7604, -95.3698, 3], ["Austin, TX", 30.2672, -97.7431, 2], ["Seattle, WA", 47.6062, -122.3321, 2],
  ["Miami, FL", 25.7617, -80.1918, 2], ["Atlanta, GA", 33.749, -84.388, 2], ["Denver, CO", 39.7392, -104.9903, 2],
  ["Boston, MA", 42.3601, -71.0589, 2], ["San Francisco, CA", 37.7749, -122.4194, 2], ["Phoenix, AZ", 33.4484, -112.074, 1],
  ["Dallas, TX", 32.7767, -96.797, 1], ["San Diego, CA", 32.7157, -117.1611, 1], ["Philadelphia, PA", 39.9526, -75.1652, 1],
];
const weighted = (cities) => cities.flatMap((c) => Array(c[3]).fill(c));

const PK_M = ["Ahmed", "Ali", "Hamza", "Usman", "Bilal", "Hassan", "Zain", "Faisal", "Omar", "Saad", "Danish", "Imran", "Kamran", "Taha", "Shahzaib", "Arslan", "Junaid", "Rizwan", "Asad", "Fahad"];
const PK_F = ["Ayesha", "Fatima", "Sana", "Hira", "Zainab", "Maryam", "Noor", "Mahnoor", "Areeba", "Iqra", "Laiba", "Rabia", "Sidra", "Hania", "Komal", "Amna", "Mehwish", "Anum", "Eman", "Zara"];
const PK_L = ["Khan", "Malik", "Ahmed", "Siddiqui", "Qureshi", "Sheikh", "Butt", "Chaudhry", "Raza", "Hussain", "Ansari", "Mirza", "Iqbal", "Baig", "Javed", "Rehman", "Farooqi", "Abbasi", "Nawaz", "Zafar", "Shah", "Aslam", "Latif", "Bhatti", "Gill"];
const US_M = ["James", "Michael", "Daniel", "Matthew", "Ethan", "Ryan", "Jason", "Tyler", "Andrew", "Brandon", "Marcus", "Anthony", "Kevin", "Nathan", "Eric", "Jordan", "Carlos", "David", "Diego", "Noah"];
const US_F = ["Emily", "Sarah", "Jessica", "Ashley", "Megan", "Olivia", "Hannah", "Samantha", "Rachel", "Lauren", "Maria", "Priya", "Aaliyah", "Natalie", "Chloe", "Victoria", "Jasmine", "Grace", "Sofia", "Madison"];
const US_L = ["Smith", "Johnson", "Williams", "Brown", "Davis", "Miller", "Wilson", "Moore", "Taylor", "Anderson", "Thomas", "Jackson", "Martin", "Lee", "Garcia", "Martinez", "Rodriguez", "Nguyen", "Patel", "Kim", "Clark", "Lewis", "Walker", "Hall", "Young", "Allen", "King", "Scott", "Green", "Baker"];
const ETHNICITY_BY_LAST = { Garcia: "Hispanic", Martinez: "Hispanic", Rodriguez: "Hispanic", Nguyen: "Asian", Kim: "Asian", Lee: "Asian", Patel: "South Asian" };

const HOBBIES = ["Reading", "Cooking", "Yoga", "Gaming", "Hiking", "Photography", "Painting", "Dancing", "Gardening", "Writing", "Music", "Cycling"];
const INTERESTS = ["Astrology", "Technology", "Travel", "Art", "Spirituality", "Meditation", "Film", "Fitness", "Nature", "Food", "Fashion", "Books"];
const ACTIVITIES = ["Outdoor & Nature Lovers", "Festivals & Events", "Community & Social Causes", "Nightlife & Socializing", "Work & Career-Oriented", "Tech & Startups", "Family & Home Life", "Health & Wellness", "Group Meditation", "Yoga Class"];
const HOBBY_PHRASE = {
  Reading: "lost in a good book", Cooking: "experimenting in the kitchen", Yoga: "on the yoga mat", Gaming: "levelling up on weekends",
  Hiking: "on a trail somewhere", Photography: "chasing golden hour with my camera", Painting: "with paint on my hands",
  Dancing: "dancing around the living room", Gardening: "talking to my plants", Writing: "journaling or writing short stories",
  Music: "with headphones on", Cycling: "out on a long ride",
};
const JOBS_PK = ["Software engineer", "Doctor", "Teacher", "Architect", "Graphic designer", "Chartered accountant", "Entrepreneur", "Pharmacist", "Banker", "Lawyer", "Content creator", "Marketing manager", "Civil engineer", "Photographer", "Data analyst", "Product manager"];
const JOBS_US = ["Nurse", "Software developer", "Product designer", "High-school teacher", "Barista & musician", "Physical therapist", "Marketing manager", "Grad student", "Chef", "Photographer", "Data scientist", "Real-estate agent", "Personal trainer", "UX researcher", "Veterinary tech", "Paralegal"];
const BIO_TEMPLATES = [
  (p) => `${p.job} in ${p.cityShort}. Happiest ${p.hobbyPhrase}. Looking for someone genuine to share good conversations and even better food.`,
  (p) => `${p.job}. ${p.sign} sun, in case you believe in that stuff (I do). Slow mornings, honest people, and ${p.hobby1} whenever I can.`,
  (p) => `Based in ${p.cityShort} and still discovering it. ${p.job} by day, ${p.hobby2} fan by night.`,
  (p) => `${p.sign} through and through. ${p.job}, ${p.hobby1} lover, terrible at small talk, great at deep ones.`,
  (p) => `Looking for the kind of connection that feels easy. ${p.job}. You'll usually find me ${p.hobbyPhrase}.`,
  (p) => `${p.job}. Coffee over almost everything. Weekends are for ${p.hobby1}. Let's see what the stars say about us.`,
  (p) => `Family, friends and ${p.hobby1}. ${p.job} in ${p.cityShort}, ${p.sign} sun, hopeless romantic with a plan.`,
];
const THRIVE = {
  Aries: "Space to take initiative, honest directness, and a partner who can match my energy without trying to control it.",
  Taurus: "Calm routines, physical affection and consistency — I open up slowly to people who are patient and reliable.",
  Gemini: "Lively conversation, variety, and someone curious enough to keep asking questions.",
  Cancer: "Emotional safety, home-cooked comfort and a partner who remembers the small things.",
  Leo: "Warmth, appreciation, and a partner who celebrates me as loudly as I celebrate them.",
  Virgo: "Thoughtful plans, tidy simplicity and a partner who appreciates quiet acts of care.",
  Libra: "Harmony, beauty around me and a partner who talks things through instead of going silent.",
  Scorpio: "Depth, loyalty and total honesty — I would rather have one real conversation than ten casual ones.",
  Sagittarius: "Freedom, adventure and a partner who treats growth as a shared journey.",
  Capricorn: "Shared goals, steady effort and a partner who respects ambition and rest equally.",
  Aquarius: "Independence, intellectual friendship and room to be a little unconventional.",
  Pisces: "Gentleness, creativity and a partner who listens with their whole attention.",
};
const PROVIDE = {
  Aries: "Courage, enthusiasm and the push to try new things together.",
  Taurus: "Steadiness, sensual comfort and a love that is built to last.",
  Gemini: "Humour, curiosity and conversations that never run dry.",
  Cancer: "Deep care, loyalty and a home that feels safe.",
  Leo: "Generosity, warmth and big-hearted encouragement.",
  Virgo: "Practical support, attention to detail and quiet reliability.",
  Libra: "Charm, fairness and a talent for keeping the peace.",
  Scorpio: "Intensity, devotion and the courage to be truly vulnerable.",
  Sagittarius: "Optimism, honesty and a sense of adventure.",
  Capricorn: "Dependability, long-term vision and calm in a crisis.",
  Aquarius: "Originality, loyalty to friends and an open mind.",
  Pisces: "Empathy, imagination and a soft place to land.",
};
const LOVE_LANGUAGES = ["WordsOfAffirmation", "ActsOfService", "ReceivingGifts", "QualityTime", "PhysicalTouch"];
const FOCUS = ["LongTerm", "Emotional", "Physical", "Spiritual", "Empowerment", "GenuineLove"];
const MBTI = ["INFJ", "ENFP", "INTJ", "ENTP", "ISFJ", "ESFJ", "INFP", "ENFJ", "ISTP", "ESTJ", "ISFP", "ESFP"];
const EDU = ["High School", "Bachelor's", "Bachelor's", "Master's", "Master's", "PhD"];
const ZODIAC = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];

// ---------------------------------------------------------------------------------------------------------------
// build the 60 profiles
// ---------------------------------------------------------------------------------------------------------------
const photo = (gender, i, name, style) =>
  style === "initials"
    ? `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&size=512&background=random&color=fff`
    : `https://randomuser.me/api/portraits/${gender === "Male" ? "men" : "women"}/${i}.jpg`;

const buildProfiles = (photoStyle, perCountry) => {
  const out = [];
  const usedNames = new Set();
  const photoIdx = { Male: shuffle([...Array(90).keys()].map((n) => n + 1)), Female: shuffle([...Array(90).keys()].map((n) => n + 1)) };
  const make = (country, count, diasporaCount) => {
    for (let n = 0; n < count; n++) {
      const diaspora = country === "United States" && n < diasporaCount;
      const pkName = country === "Pakistan" || diaspora;
      const gender = n % 2 === 0 ? "Female" : "Male"; // exactly balanced
      let first, last, key;
      do {
        first = pick(pkName ? (gender === "Male" ? PK_M : PK_F) : gender === "Male" ? US_M : US_F);
        last = pick(pkName ? PK_L : US_L);
        key = `${first}.${last}`.toLowerCase();
      } while (usedNames.has(key));
      usedNames.add(key);

      const home = pick(weighted(country === "Pakistan" ? PK_CITIES : US_CITIES));
      const birth = diaspora ? pick(weighted(PK_CITIES)) : chance(0.78) ? home : pick(weighted(country === "Pakistan" ? PK_CITIES : US_CITIES));
      const year = int(1989, 2004);
      const dob = new Date(Date.UTC(year, int(0, 11), int(1, 28)));
      const today = new Date();
      const age = today.getUTCFullYear() - dob.getUTCFullYear() - (today < new Date(Date.UTC(today.getUTCFullYear(), dob.getUTCMonth(), dob.getUTCDate())) ? 1 : 0);
      // Pakistani members are all listed as heterosexual (same-sex relationships are illegal there)
      const orient = country === "Pakistan" || chance(0.88) ? "Heterosexual" : chance(0.6) ? "Bisexual" : "Homosexual";
      const opposite = gender === "Male" ? "Female" : "Male";
      const interestedIn = orient === "Heterosexual" ? [opposite] : orient === "Bisexual" ? ["Male", "Female"] : [gender];
      const hobbies = sample(HOBBIES, int(3, 5));
      const traditional = country === "Pakistan" ? chance(0.55) : chance(0.3);
      out.push({
        email: `${first}.${last}@${DEMO_DOMAIN}`.toLowerCase(),
        fullName: `${first} ${last}`,
        first, gender, country, diaspora, home, birth, dob,
        age,
        orient, interestedIn, hobbies,
        interests: sample(INTERESTS, int(3, 5)),
        activities: sample(ACTIVITIES, int(2, 3)),
        job: pick(country === "Pakistan" ? JOBS_PK : JOBS_US),
        ethnicity: pkName ? "South Asian" : ETHNICITY_BY_LAST[last] || (chance(0.7) ? "White" : "Black"),
        timeOfBirth: `${String(int(0, 23)).padStart(2, "0")}:${pick(["00", "05", "10", "15", "20", "30", "40", "45", "50"])}`,
        loveLanguages: sample(LOVE_LANGUAGES, int(1, 3)),
        relationshipType: traditional ? "Traditional" : "Modern",
        compatibilityFocus: pick(FOCUS),
        soulmateBelief: chance(0.7), sharedSpirituality: chance(0.55), independenceInLove: chance(0.5),
        mbti: pick(MBTI), education: pick(EDU),
        verified: chance(0.4), isPrivate: chance(0.12),
        active: chance(0.7) ? int(0, 3 * 24) : int(3 * 24, 12 * 24), // hours since last seen
        createdDaysAgo: int(3, 60),
        image: photo(gender, photoIdx[gender].pop(), `${first} ${last}`, photoStyle),
        extraImages: [1, 2].map((k) => `https://picsum.photos/seed/${key}-${k}/600/800`),
      });
    }
  };
  make("Pakistan", perCountry, 0);
  make("United States", perCountry, Math.round(perCountry / 6)); // a few US-based members were born in Pakistan
  return out;
};

// ---------------------------------------------------------------------------------------------------------------
// actions
// ---------------------------------------------------------------------------------------------------------------
const remove = async () => {
  const r = await prisma.user.deleteMany({ where: { email: { endsWith: `@${DEMO_DOMAIN}` } } });
  console.log(`✔ removed ${r.count} demo members (their matches, signals and chats went with them)`);
};

const seedMembers = async (profiles, services) => {
  const { hashPassword, computeAndStoreChart, calculateChart, passwordError } = services;
  const password = process.env.DEMO_PASSWORD || "";
  const err = passwordError(password);
  if (err || password.length < 10) {
    console.error("✖ Set DEMO_PASSWORD (10+ characters, letters and numbers), e.g.  DEMO_PASSWORD='Soulties2026Demo' node prisma/seed-demo.mjs");
    process.exit(1);
  }
  const passwordHash = await hashPassword(password);

  // make sure the catalogue names we connect to exist
  await prisma.hobby.createMany({ data: HOBBIES.map((name) => ({ name })), skipDuplicates: true });
  await prisma.interest.createMany({ data: INTERESTS.map((name) => ({ name })), skipDuplicates: true });
  await prisma.socialActivity.createMany({ data: ACTIVITIES.map((name) => ({ name })), skipDuplicates: true });

  const existing = new Set((await prisma.user.findMany({ where: { email: { endsWith: `@${DEMO_DOMAIN}` } }, select: { email: true } })).map((u) => u.email));
  let created = 0;
  let skipped = 0;
  const now = Date.now();

  for (const p of profiles) {
    if (existing.has(p.email)) { skipped++; continue; }

    // real astrology: used for the bio text now, persisted below by the production code path
    const chart = calculateChart({ date: p.dob, time: p.timeOfBirth, latitude: p.birth[1], longitude: p.birth[2] });
    const sign = chart.placements?.sunSign || pick(ZODIAC);
    const cityShort = p.home[0].split(",")[0];
    const bio = pick(BIO_TEMPLATES)({ job: p.job, cityShort, hobbyPhrase: HOBBY_PHRASE[p.hobbies[0]], hobby1: p.hobbies[0].toLowerCase(), hobby2: p.hobbies[1].toLowerCase(), sign });
    const bornInPakistan = p.country === "Pakistan" || p.diaspora;
    const birthPlace = bornInPakistan ? `${p.birth[0]}, Pakistan` : `${p.birth[0]}, USA`;
    const homePlace = p.country === "Pakistan" ? `${p.home[0]}, Pakistan` : `${p.home[0]}, USA`;
    const jitter = () => (rand() - 0.5) * 0.08;

    const user = await prisma.user.create({
      data: {
        email: p.email,
        password: passwordHash,
        isVerified: true,
        isOnboarded: true,
        verificationStatus: p.verified ? "APPROVED" : "UNVERIFIED",
        lastActiveAt: new Date(now - p.active * 3600 * 1000),
        createdAt: new Date(now - p.createdDaysAgo * 86400000),
        profile: {
          create: {
            fullName: p.fullName, gender: p.gender, dateOfBirth: p.dob, sexualOrientation: p.orient, ethnicity: p.ethnicity,
            personalityType: p.mbti, relationshipStatus: "Single", educationLevel: p.education,
            timeOfBirth: p.timeOfBirth, locationOfBirth: birthPlace, location: homePlace, country: p.country,
            birthLatitude: p.birth[1], birthLongitude: p.birth[2],
            latitude: p.home[1] + jitter(), longitude: p.home[2] + jitter(),
            profileImage: p.image, images: [p.image, ...p.extraImages], bio,
            zodiacPreference: chance(0.25) ? pick(ZODIAC) : null,
          },
        },
        privacySettings: { create: { profilePublic: !p.isPrivate, showLocation: true, showZodiac: true, showHobbies: true, showInterests: true, showActivities: true, showSocial: true } },
        astrologicalProfile: { create: {} },
        preferences: {
          create: {
            soulmateBelief: p.soulmateBelief, loveLanguages: p.loveLanguages, relationshipType: p.relationshipType,
            sharedSpirituality: p.sharedSpirituality, independenceInLove: p.independenceInLove, compatibilityFocus: p.compatibilityFocus,
            minAge: Math.max(18, p.age - 8), maxAge: Math.min(70, p.age + 12), interestedIn: p.interestedIn,
          },
        },
        hobbies: { connect: p.hobbies.map((name) => ({ name })) },
        interests: { connect: p.interests.map((name) => ({ name })) },
        socialActivities: { connect: p.activities.map((name) => ({ name })) },
        UserImage: { create: [p.image, ...p.extraImages].map((url, i) => ({ url, isPrimary: i === 0 })) },
      },
      select: { id: true },
    });

    // persist the chart exactly like production does (all planets, houses, rising sign, energy signature)
    const astro = await computeAndStoreChart(user.id);
    await prisma.astrologicalProfile.update({
      where: { userId: user.id },
      data: { forMeToThrive: THRIVE[astro?.sunSign || sign], whatICanProvide: PROVIDE[astro?.sunSign || sign] },
    });
    created++;
    if (created % 10 === 0) console.log(`  … ${created} created`);
  }
  console.log(`✔ demo members: ${created} created, ${skipped} already existed`);
  const byCountry = await prisma.userProfile.groupBy({ by: ["country"], where: { user: { email: { endsWith: `@${DEMO_DOMAIN}` } } }, _count: { _all: true } });
  console.log("  " + byCountry.map((c) => `${c.country}: ${c._count._all}`).join("   "));
};

// A ready-made inbox for one real test account -------------------------------------------------------------------
const CONVERSATIONS = [
  [["them", "Hey! Your answer about the sea made me smile 🌊"], ["me", "Haha thank you! Yours made me curious too."], ["them", "So what's the best place you've ever been to?"], ["me", "Hard to pick — anywhere with mountains and good chai."], ["them", "Okay now I'm intrigued. Coffee this week?"]],
  [["them", "Okay I have to ask — are you a morning or a night person?"], ["me", "Night. Definitely night."], ["them", "Same!! Finally someone who gets it 😄"], ["them", "What do you usually do when you can't sleep?"]],
  [["them", "I love that we both picked the same song 🎶"], ["me", "It's on repeat for me lately."], ["them", "Send me three more songs like it and I'll send you mine."]],
];
const SIGNALS = [
  ["SONG", ["Golden Hour — JVKE", "Tum Se Hi — Mohit Chauhan", "Sunflower — Post Malone & Swae Lee", "Kun Faya Kun — A. R. Rahman", "Better Together — Jack Johnson"]],
  ["WORD", ["Serendipity", "Wanderlust", "Sukoon", "Magnetic", "Ethereal"]],
  ["REFLECTION", ["I feel most like myself outside at sunrise.", "Lately I've been learning that rest is productive too.", "I'm drawn to people who ask second questions."]],
];

const seedFor = async (email, services) => {
  const { computeAndStoreChart, refreshPool, encryptText } = services;
  try {
    encryptText("probe"); // chat history is stored encrypted; fail early if the key in .env is unusable
  } catch (e) {
    console.error(`✖ ${e.message}\n  Fix MESSAGE_ENCRYPTION_KEY in .env first (32 random bytes, base64):  node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`);
    process.exit(1);
  }
  const target = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, include: { profile: true, astrologicalProfile: true } });
  if (!target) { console.error(`✖ no account with the email ${email} — register it in the app first`); process.exit(1); }
  if (target.email.endsWith(`@${DEMO_DOMAIN}`)) { console.error("✖ that is a demo account; use a real test account"); process.exit(1); }
  if (!target.profile?.dateOfBirth) { console.error("✖ that account has no profile / birth details yet — finish onboarding first"); process.exit(1); }
  if (!target.isVerified) { await prisma.user.update({ where: { id: target.id }, data: { isVerified: true } }); console.log("  (marked the email of that test account as verified)"); }
  if (!target.astrologicalProfile?.sunSign) await computeAndStoreChart(target.id);

  await refreshPool(target.id);
  const picks = await prisma.compatibilitySuggestion.findMany({
    where: { userId: target.id, suggestedUser: { email: { endsWith: `@${DEMO_DOMAIN}` } } },
    orderBy: { percentage: "desc" },
    take: 8,
    include: { suggestedUser: { select: { id: true, profile: { select: { fullName: true } } } } },
  });
  if (picks.length < 5) { console.error(`✖ only ${picks.length} demo members fit this account's age/gender preferences. Check its preferences (PATCH /preferences/me) and birth details.`); process.exit(1); }

  const firstName = (target.profile.fullName || "").split(" ")[0] || "there";

  // 2 connected conversations -------------------------------------------------------------------------------
  const connected = picks.slice(0, 2);
  for (const [i, s] of connected.entries()) {
    const demoId = s.suggestedUser.id;
    const already = await prisma.match.findUnique({ where: { userId_matchedUserId: { userId: target.id, matchedUserId: demoId } } });
    if (already?.status === "CONNECTED") { console.log(`  = already connected with ${s.suggestedUser.profile.fullName}`); continue; }
    const connectedAt = new Date(Date.now() - (5 - i * 2) * 86400000);
    const convo = CONVERSATIONS[i % CONVERSATIONS.length];
    await prisma.$transaction([
      prisma.energySignal.createMany({ data: [
        { senderId: demoId, receiverId: target.id, type: "SONG", content: pick(SIGNALS[0][1]), acknowledged: true, createdAt: connectedAt },
        { senderId: target.id, receiverId: demoId, type: "WORD", content: pick(SIGNALS[1][1]), acknowledged: true, createdAt: new Date(connectedAt.getTime() + 3600000) },
      ] }),
      prisma.match.upsert({ where: { userId_matchedUserId: { userId: target.id, matchedUserId: demoId } }, update: { status: "CONNECTED", connectedAt }, create: { userId: target.id, matchedUserId: demoId, score: s.percentage, status: "CONNECTED", connectedAt } }),
      prisma.match.upsert({ where: { userId_matchedUserId: { userId: demoId, matchedUserId: target.id } }, update: { status: "CONNECTED", connectedAt }, create: { userId: demoId, matchedUserId: target.id, score: s.percentage, status: "CONNECTED", connectedAt } }),
      prisma.chat.createMany({
        data: convo.map(([who, text], k) => ({
          senderId: who === "them" ? demoId : target.id,
          receiverId: who === "them" ? target.id : demoId,
          message: encryptText(text.replace("{name}", firstName)),
          timestamp: new Date(connectedAt.getTime() + (k + 1) * 47 * 60000),
          // the last message from them is still unread so the inbox shows a badge
          isRead: !(who === "them" && k >= convo.length - 1),
        })),
      }),
      prisma.notification.create({ data: { title: "It's a match! 💫", message: "You both reached out — chat is now unlocked.", targetType: "USER_TYPE", userType: "system:new_match", recipients: { create: { userId: target.id, isRead: i === 0 } } } }),
    ]);
    console.log(`  ✔ chat with ${s.suggestedUser.profile.fullName} (${s.percentage}% compatible), ${convo.length} messages`);
  }

  // 3 incoming signals, waiting for a reply -----------------------------------------------------------------
  for (const [i, s] of picks.slice(2, 5).entries()) {
    const demoId = s.suggestedUser.id;
    const dup = await prisma.energySignal.findFirst({ where: { senderId: demoId, receiverId: target.id } });
    if (dup) { console.log(`  = ${s.suggestedUser.profile.fullName} already signalled`); continue; }
    const [type, contents] = SIGNALS[i % SIGNALS.length];
    await prisma.$transaction([
      prisma.energySignal.create({ data: { senderId: demoId, receiverId: target.id, type, content: pick(contents), createdAt: new Date(Date.now() - (i + 1) * 5 * 3600000) } }),
      prisma.match.upsert({ where: { userId_matchedUserId: { userId: demoId, matchedUserId: target.id } }, update: {}, create: { userId: demoId, matchedUserId: target.id, score: s.percentage, status: "PENDING" } }),
      prisma.notification.create({ data: { title: "Someone feels a pull toward you ✨", message: "You received an energy signal. Respond to unlock chat.", targetType: "USER_TYPE", userType: "system:energy_signal", recipients: { create: { userId: target.id } } } }),
    ]);
    console.log(`  ✔ incoming ${type} signal from ${s.suggestedUser.profile.fullName} (${s.percentage}% compatible) — reply to unlock chat`);
  }
  console.log(`\n✔ ${target.email} now has 2 conversations, 3 signals to answer, and notifications.`);
};

// ---------------------------------------------------------------------------------------------------------------
async function main() {
  if ((process.env.NODE_ENV || "").toLowerCase() === "production" && !flag("--allow-production")) {
    console.error("✖ NODE_ENV=production. Demo accounts on a live server are for demos only — add --allow-production if you really mean it (remove them later with --remove).");
    process.exit(1);
  }
  if (flag("--remove")) return remove();

  const [{ hashPassword }, { computeAndStoreChart }, { calculateChart }, { passwordError }, { refreshPool }, { encryptText }] = await Promise.all([
    import("../src/utils/password.util.js"),
    import("../src/services/astro.service.js"),
    import("../src/utils/astrologyCalculator.util.js"),
    import("../src/utils/validators.util.js"),
    import("../src/services/match.service.js"),
    import("../src/utils/crypto.util.js"),
  ]);
  const services = { hashPassword, computeAndStoreChart, calculateChart, passwordError, refreshPool, encryptText };

  const perCountry = Math.min(90, Math.max(10, parseInt(opt("--per-country") || "30", 10) || 30));
  const profiles = buildProfiles(opt("--photos") === "initials" ? "initials" : "portraits", perCountry);
  await seedMembers(profiles, services);
  const forEmail = opt("--for");
  if (forEmail) await seedFor(forEmail, services);

  const examples = [profiles[0], profiles[perCountry]].map((p) => p.email);
  console.log(`\nDemo members can log in with their email and the DEMO_PASSWORD you set, e.g. ${examples.join("  or  ")}`);
  console.log(`All demo emails end with @${DEMO_DOMAIN}. Remove them all with:  node prisma/seed-demo.mjs --remove`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
