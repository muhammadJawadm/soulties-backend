import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { faker } from "@faker-js/faker";

const prisma = new PrismaClient();

const HOBBIES = ["Reading", "Cooking", "Yoga", "Gaming", "Hiking"];
const INTERESTS = ["Astrology", "Technology", "Travel", "Art"];
const ACTIVITIES = ["Meditation", "Running", "Swimming"];
const SOCIAL_ACTIVITIES = ["Group Meditation", "Yoga Class", "Gaming Meetup"];
const LOVE_LANGUAGES = [
  "WordsOfAffirmation",
  "ActsOfService",
  "ReceivingGifts",
  "QualityTime",
  "PhysicalTouch",
];
const RELATIONSHIP_TYPES = ["Traditional", "Modern"];
const COMPATIBILITY_FOCUS = [
  "LongTerm",
  "Emotional",
  "Physical",
  "Spiritual",
  "Empowerment",
  "GenuineLove",
];
const ZODIAC_SIGNS = [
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

const MATCH_DESCRIPTIONS = [
  "A soulful connection with deep emotional resonance.",
  "Highly compatible life goals and spiritual values.",
  "Strong alignment in communication and intellectual interests.",
  "A harmonious match with great potential for long-term growth.",
  "Shared passion for life and mutual understanding.",
  "A natural chemistry that transcends initial attraction.",
  "Supportive and nurturing energy perfectly balanced.",
  "An exceptional match with profound spiritual symmetry.",
];

const THRIVE_STRINGS = [
  "Deep emotional honesty and a safe space to express my vulnerability.",
  "Consistency in communication and a shared vision for our spiritual journey.",
  "Small acts of kindness and intellectual stimulation that keeps me engaged.",
  "Full transparency and a partner who values personal growth as much as I do.",
  "A balance between shared adventures and quiet moments of reflection.",
];

const PROVIDE_STRINGS = [
  "Unwavering loyalty and a deep capacity for understanding your silent needs.",
  "A grounded presence that brings stability even in the most chaotic times.",
  "Creative inspiration and a constant encouragement to chase your dreams.",
  "Profound empathy and a commitment to building a life filled with purpose.",
];

const COMPLAINT_TEMPLATES = [
  {
    subject: "Profile Verification Issue",
    description:
      "My profile is still pending verification after 48 hours. Please check.",
  },
  {
    subject: "Incorrect Match Score",
    description:
      "The compatibility score seems very low for someone with similar interests.",
  },
  {
    subject: "Subscription Not Activating",
    description:
      "I paid for the Gold plan but my account is still showing as Free.",
  },
  {
    subject: "App Crashing on Launch",
    description: "Every time I try to open the app, it closes automatically.",
  },
  {
    subject: "Unable to Upload Profile Photo",
    description:
      "I've tried multiple times but the app won't let me upload my secondary photos.",
  },
];

const FEEDBACK_MESSAGES = [
  "The soulmate match feature is actually quite interesting! Love the interface.",
  "Great app, but I wish there were more filtering options for interests.",
  "Thanks for helping me find people with similar spiritual values.",
  "The app is very smooth and the design is premium. Good job!",
  "I'm enjoying the experience so far. Very different from other dating apps.",
];

function getRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getRandomArray(arr, maxLength = 2) {
  const shuffled = arr.sort(() => 0.5 - Math.random());
  return shuffled.slice(0, Math.min(maxLength, arr.length));
}

async function main() {
  console.log("Seeding database with faker data...");

  // --------------------
  // HOBBIES, INTERESTS, ACTIVITIES
  // --------------------
  await prisma.hobby.createMany({
    data: HOBBIES.map((name) => ({ name })),
    skipDuplicates: true,
  });
  await prisma.interest.createMany({
    data: INTERESTS.map((name) => ({ name })),
    skipDuplicates: true,
  });
  await prisma.activity.createMany({
    data: ACTIVITIES.map((name) => ({ name })),
    skipDuplicates: true,
  });
  await prisma.socialActivity.createMany({
    data: SOCIAL_ACTIVITIES.map((name) => ({ name })),
    skipDuplicates: true,
  });

  // --------------------
  // SUPER ADMIN
  // --------------------
  const adminPassword = await bcrypt.hash("admin123", 10);
  const superAdmin = await prisma.admin.upsert({
    where: { email: "admin@example.com" },
    update: {},
    create: {
      fullName: "Super Admin",
      email: "admin@example.com",
      password: adminPassword,
      role: "ADMIN",
      profile: {
        create: {
          bio: "I manage everything",
          avatar: faker.image.avatar(),
          phone: `+923${faker.string.numeric(9)}`,
          country: "Pakistan",
          address: faker.location.streetAddress(),
        },
      },
    },
  });

  // --------------------
  // CREATE 12 USERS
  // --------------------
  const users = [];
  const userPassword = await bcrypt.hash("user123", 10);

  const SPECIFIC_NAMES = [
    { name: "Kashan", gender: "male" },
    { name: "Qasim", gender: "male" },
    { name: "Gul Arzoo", gender: "female" },
    { name: "Umer", gender: "male" },
    { name: "Talha", gender: "male" },
    { name: "Hamza", gender: "male" },
    { name: "Irfan", gender: "male" },
    { name: "Zarak", gender: "male" },
    { name: "Hassan", gender: "male" },
    { name: "Gul Sabeen", gender: "female" },
    { name: "Ayesha", gender: "female" },
    { name: "Zainab", gender: "female" },
  ];

  for (const { name: fullName, gender } of SPECIFIC_NAMES) {
    const user = await prisma.user.create({
      data: {
        email: faker.internet
          .email({ firstName: fullName.split(" ")[0] })
          .toLowerCase(),
        password: userPassword,
        isVerified: true,
        profile: {
          create: {
            fullName,
            gender,
            phoneNumber: `+923${faker.string.numeric(9)}`,
            dateOfBirth: faker.date.birthdate({
              min: 18,
              max: 40,
              mode: "age",
            }),
            sexualOrientation: getRandom([
              "Heterosexual",
              "Homosexual",
              "Bisexual",
            ]),

            ethnicity: faker.helpers.arrayElement([
              "Caucasian",
              "Hispanic",
              "Asian",
              "African",
              "Mixed",
            ]),
            personalityType: faker.helpers.arrayElement([
              "INFJ",
              "ENTP",
              "INTJ",
              "ESFP",
            ]),
            relationshipStatus: getRandom([
              "Single",
              "In a Relationship",
              "Complicated",
            ]),
            educationLevel: getRandom([
              "High School",
              "Bachelor's",
              "Master's",
              "PhD",
            ]),
            profileImage: faker.image.avatar(),
            images: [faker.image.avatar(), faker.image.avatar()],
            bio: faker.lorem.sentence(),
            zodiacPreference: getRandom(ZODIAC_SIGNS),
            country: "Pakistan",
            location: faker.location.streetAddress(),
          },
        },
        astrologicalProfile: {
          create: {
            sunSign: getRandom(ZODIAC_SIGNS),
            moonSign: getRandom(ZODIAC_SIGNS),
            risingSign: getRandom(ZODIAC_SIGNS),
            venusSign: getRandom(ZODIAC_SIGNS),
            marsSign: getRandom(ZODIAC_SIGNS),
            forMeToThrive: getRandom(THRIVE_STRINGS),
            whatICanProvide: getRandom(PROVIDE_STRINGS),
          },
        },
        preferences: {
          create: {
            soulmateBelief: faker.datatype.boolean(),
            loveLanguages: getRandomArray(LOVE_LANGUAGES),
            relationshipType: getRandom(RELATIONSHIP_TYPES),
            sharedSpirituality: faker.datatype.boolean(),
            independenceInLove: faker.datatype.boolean(),
            compatibilityFocus: getRandom(COMPATIBILITY_FOCUS),
          },
        },
        privacySettings: {
          create: {
            profilePublic: true,
            showLocation: true,
            showZodiac: true,
            showHobbies: true,
            showInterests: true,
            showActivities: true,
            showSocial: true,
          },
        },
        Lifestyle: {
          create: {
            hobbies: {
              connect: getRandomArray(HOBBIES).map((name) => ({ name })),
            },
            interests: {
              connect: getRandomArray(INTERESTS).map((name) => ({ name })),
            },
            activities: {
              connect: getRandomArray(ACTIVITIES).map((name) => ({ name })),
            },
          },
        },
      },
    });
    users.push(user);
  }

  // --------------------
  // BLOGS
  // --------------------
  for (let i = 0; i < 5; i++) {
    await prisma.blog.create({
      data: {
        title: faker.lorem.sentence(),
        content: faker.lorem.paragraphs(2),
        slug: faker.helpers.slugify(faker.lorem.words(3)),
        image: faker.image.url(),
        tags: getRandomArray(
          ["Astrology", "Love", "Tips", "Life", "Relationships"],
          3,
        ),
        isPublished: true,
        adminId: superAdmin.id,
      },
    });
  }

  // --------------------
  // MATCHES BETWEEN USERS
  // --------------------
  for (let i = 0; i < users.length; i++) {
    for (let j = i + 1; j < users.length; j++) {
      const isPerfect = faker.datatype.boolean({ probability: 0.1 });
      const description = isPerfect
        ? "An extraordinary 'Twin Flame' connection with ultimate compatibility."
        : getRandom(MATCH_DESCRIPTIONS);

      await prisma.match.create({
        data: {
          score: isPerfect
            ? faker.number.int({ min: 800, max: 1000 })
            : faker.number.int({ min: 500, max: 799 }),
          description,
          userId: users[i].id,
          matchedUserId: users[j].id,
          isPerfect,
          compatibilityBreakdown: {
            overall: isPerfect
              ? faker.number.int({ min: 90, max: 100 })
              : faker.number.int({ min: 60, max: 89 }),
          },
        },
      });
    }
  }

  // --------------------
  // COMPLAINTS & FEEDBACK
  // --------------------
  for (const user of users) {
    const complaint = getRandom(COMPLAINT_TEMPLATES);
    await prisma.complaint.create({
      data: {
        subject: complaint.subject,
        description: complaint.description,
        status: getRandom(["Pending", "Resolved"]),
        userId: user.id,
      },
    });

    await prisma.feedback.create({
      data: {
        message: getRandom(FEEDBACK_MESSAGES),
        userId: user.id,
      },
    });
  }

  // --------------------
  // SUBSCRIPTION PLANS
  // --------------------
  const subscriptionPlans = [
    {
      name: "Free",
      description: "Basic access with limited features",
      price: 0,
      features: { matches: 5, messages: 10 },
    },
    {
      name: "Silver",
      description: "Unlock more matches and messaging",
      price: 9.99,
      features: { matches: 50, messages: 100 },
    },
    {
      name: "Gold",
      description: "Unlimited matches and messages + perks",
      price: 19.99,
      features: {
        matches: "Unlimited",
        messages: "Unlimited",
        premiumSupport: true,
      },
    },
  ];

  const plans = [];
  for (const plan of subscriptionPlans) {
    const createdPlan = await prisma.subscriptionPlan.upsert({
      where: { name: plan.name },
      update: {},
      create: plan,
    });
    plans.push(createdPlan);
  }

  // --------------------
  // ASSIGN RANDOM SUBSCRIPTIONS TO USERS
  // --------------------
  for (const user of users) {
    const plan = getRandom(plans);
    await prisma.subscription.create({
      data: {
        userId: user.id,
        planId: plan.id,
        price: plan.price,
        nextBilling: faker.date.soon(30),
        billingCycle: getRandom(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"]),
      },
    });
  }

  // --------------------
  // NOTIFICATIONS
  // --------------------
  await prisma.notification.create({
    data: {
      title: "Welcome to Soul Ties",
      message: "Complete your profile to get matches and updates!",
      targetType: "ALL_USERS",
      adminId: superAdmin.id,
    },
  });

  console.log("Faker seed completed successfully!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
