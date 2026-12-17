/**
 * seed-content-pages.js
 * Seeds default ContentPage records for all PageType enum values.
 * Run with: node prisma/seed-content-pages.js
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const defaultPages = [
  {
    type: "ABOUT_US",
    title: "About Us",
    content:
      "SoulTies is a spiritual dating platform designed to connect people through cosmic compatibility, energy signatures, and astrological alignment. Our mission is to help you find your soulmate by going beyond surface-level matching and exploring the deeper energetic bonds that truly unite people.",
    version: "1.0",
    isActive: true,
  },
  {
    type: "ONBOARDING_TEXT",
    title: "Onboarding Text",
    content:
      "Welcome to SoulTies! We're excited to have you on this journey to discover meaningful connections. Complete your profile by sharing your astrological details, interests, and energy signature so we can find your most compatible matches. Your soul journey begins here.",
    version: "1.0",
    isActive: true,
  },
  {
    type: "ASTROLOGY_TOOLTIPS",
    title: "Astrology Tooltips",
    content:
      "Your Sun Sign represents your core identity and ego. Your Moon Sign governs your emotions and inner world. Your Rising Sign (Ascendant) is how others perceive you at first glance. Venus Sign influences love and relationships. Mars Sign drives your passion and energy. Together, these signs create your unique cosmic blueprint.",
    version: "1.0",
    isActive: true,
  },
  {
    type: "PRIVACY_POLICY",
    title: "Privacy Policy",
    content:
      "At SoulTies, your privacy is our priority. We collect only the information necessary to provide our services, including your profile data, astrological information, and usage analytics. We never sell your personal data to third parties. All data is encrypted in transit and at rest. You have the right to access, update, or delete your data at any time. For questions, contact us at privacy@soulties.com.",
    version: "1.0",
    isActive: true,
  },
  {
    type: "TERMS_CONDITIONS",
    title: "Terms & Conditions",
    content:
      "By using SoulTies, you agree to our Terms and Conditions. You must be 18 years or older to use this platform. You are responsible for maintaining the confidentiality of your account credentials. Any misuse, harassment, or fraudulent activity will result in immediate account termination. SoulTies reserves the right to modify these terms at any time with notice to users. Continued use of the platform constitutes acceptance of updated terms.",
    version: "1.0",
    isActive: true,
  },
];

async function main() {
  console.log("🌱 Seeding content pages...\n");

  for (const page of defaultPages) {
    const existing = await prisma.contentPage.findUnique({
      where: { type: page.type },
    });

    if (existing) {
      console.log(`  ⚠️  ${page.type} already exists — skipping.`);
    } else {
      await prisma.contentPage.create({ data: page });
      console.log(`  ✅  Created: ${page.type}`);
    }
  }

  console.log("\n✨ Content page seeding complete!");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
