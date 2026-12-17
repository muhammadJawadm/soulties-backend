# 🔹 API Generation Prompt Template

I need you to generate an **Express + Prisma API** using the following rules and structure:

### 1. General Requirements

- Use **Prisma** for database queries.
- Use **Express Router** for endpoints.
- Import and use `authticate` middleware for authenticated routes.
- Use the provided **response utility functions** (`successResponse`, `errorResponse`, `notFoundResponse`, etc.) instead of manually writing `res.json()`.
- Each function must use **try/catch** with proper error handling.
- Use **select** in Prisma queries to avoid returning sensitive fields (e.g., password, tokens).
- Make sure responses are always **consistent** (success, message, data).
- use this format for comments in the controllers APIs

/\*\*

- Login (email/password)
  \*/

### 2. Response Utility Functions (must be used)

```js
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  unauthorizedResponse,
  forbiddenResponse,
  validationErrorResponse,
} from "../../utils/response.util.js";
```

### 3. Controller Structure

Each controller function must follow this format:

- `try/catch` block.
- Inside `try`: Perform Prisma query → return `successResponse(res, data, "Message")`.
- If resource not found → use `notFoundResponse(res, "Message")`.
- If validation error (e.g., missing fields) → use `validationErrorResponse(res, errors)`.
- In `catch`: log the error → return `errorResponse(res, "Message")`.

### 4. Router Structure

- Import controller functions.
- Wrap routes with `authticate` where authentication is required.
- Follow RESTful conventions (`GET`, `POST`, `PATCH`, `DELETE`).

### 5. Example (User API)

Here is an example you must follow as a template for **all future APIs**:

#### Controller (`controllers/user.controller.js`)

```jsimport prisma from "../prisma/client.js";
import bcrypt from "bcryptjs";
import {
    successResponse,
    errorResponse,
    notFoundResponse,
    validationErrorResponse,
} from "../utils/response.util.js";

/**
 * Get all users
 */
export const getAllUsers = async (_req, res) => {
    try {
        const users = await prisma.user.findMany({
            select: {
                id: true,
                fullName: true,
                email: true,
                phoneNumber: true,
                createdAt: true,
                updatedAt: true,
                profile: {
                    select: {
                        gender: true,
                        dateOfBirth: true,
                        country: true,
                        profileImage: true,
                        bio: true,
                    },
                },
                subscription: {
                    select: {
                        plan: { select: { name: true, price: true } },
                        billingCycle: true,
                    },
                },
            },
            orderBy: { createdAt: "desc" },
        });

        return successResponse(res, users, "Users fetched successfully");
    } catch (err) {
        console.error(err);
        return errorResponse(res, "Failed to fetch users");
    }
};

/**
 * Get current logged-in user's profile (protected)
 */
export const getAuthProfile = async (req, res) => {
    try {
        const auth = req.user;
        const user = await prisma.user.findUnique({
            where: { id: auth.id },
            select: safeUserSelect,
        });

        if (!user) return notFoundResponse(res, "User not found");
        return successResponse(res, user, "Profile fetched successfully");
    } catch (err) {
        console.error(err);
        return errorResponse(res, "Failed to fetch profile");
    }
};

/**
 * Update profile (protected)
 */
export const updateProfile = async (req, res) => {
    try {
        const auth = req.user;
        const updates = req.body || {};
        delete updates.password;

        const user = await prisma.user.update({
            where: { id: auth.id },
            data: updates,
            select: safeUserSelect,
        });

        return successResponse(res, user, "Profile updated successfully");
    } catch (err) {
        console.error(err);
        return errorResponse(res, "Failed to update profile");
    }
};

/**
 * Change password (protected)
 */
export const changePassword = async (req, res) => {
    try {
        const auth = req.user;
        const { oldPassword, newPassword } = req.body || {};
        const errors = [];
        if (!oldPassword) errors.push({ field: "oldPassword", message: "Old password required" });
        if (!newPassword) errors.push({ field: "newPassword", message: "New password required" });
        if (errors.length) return validationErrorResponse(res, errors);

        const user = await prisma.user.findUnique({ where: { id: auth.id } });
        if (!user) return notFoundResponse(res, "User not found");

        const valid = await bcrypt.compare(oldPassword, user.password);
        if (!valid) return unauthorizedResponse(res, "Old password is incorrect");

        const hashed = await bcrypt.hash(newPassword, 10);
        await prisma.user.update({ where: { id: auth.id }, data: { password: hashed } });

        await prisma.userToken.updateMany({ where: { userid: auth.id }, data: { isValid: false } });

        return successResponse(res, null, "Password changed successfully");
    } catch (err) {
        console.error(err);
        return errorResponse(res, "Failed to change password");
    }
};

/**
 * Delete account (protected)
 */
export const deleteAccount = async (req, res) => {
    try {
        const auth = req.user;
        await prisma.user.delete({ where: { id: auth.id } });
        return successResponse(res, null, "Account deleted successfully");
    } catch (err) {
        console.error(err);
        return errorResponse(res, "Failed to delete account");
    }
};
```

#### Router (`routes/user.routes.js`)

```jsimport express from "express";
import {
    getAllUsers,
    getAuthProfile,
    updateProfile,
    changePassword,
    deleteAccount,
} from "../controllers/user.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Protected
router.get("/", authenticate, getAllUsers);
router.get("/me", authenticate, getAuthProfile);
router.patch("/me", authenticate, updateProfile);
router.post("/me/change-password", authenticate, changePassword);
router.delete("/me", authenticate, deleteAccount);

export default router;

```

---

✅ From now on, whenever I ask you to generate a new API, follow this **same structure and conventions**.

so i need you to creat me an API for dashboard to get the data i need  but provide me proper API endpoints and logics

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

//////////////////////////////
// ENUMS
//////////////////////////////

enum AuthProvider {
  EMAIL
  PHONE
  GOOGLE
  APPLE
}

enum TokenType {
  ACCESS
  REFRESH
  VERIFICATION
  PASSWORD_RESET
  OTP
}

enum PageType {
  ABOUT_US
  ONBOARDING_TEXT
  ASTROLOGY_TOOLTIPS
  TERMS_CONDITIONS
  PRIVACY_POLICY
}

enum ZodiacSign {
  Aries
  Taurus
  Gemini
  Cancer
  Leo
  Virgo
  Libra
  Scorpio
  Sagittarius
  Capricorn
  Aquarius
  Pisces
}

enum BillingCycle {
  DAILY
  WEEKLY
  MONTHLY
  YEARLY
}

enum LoveLanguage {
  WordsOfAffirmation
  ActsOfService
  ReceivingGifts
  QualityTime
  PhysicalTouch
}

enum RelationshipType {
  Traditional
  Modern
}

enum CompatibilityFocus {
  LongTerm
  Emotional
  Physical
  Spiritual
  Empowerment
  GenuineLove
}

enum AppSection {
  Welcome
  Matches
  Updates
  Chats
  Profile
  Explore
  Forecast
  CosmicForecast
}

enum AstroCategory {
  Emotions
  LoveAndRelationship
  CareerAndFinances
  ForMeToThrive
  WhatICanProvide
}

enum UpdateFrequency {
  DAILY
  WEEKLY
  MONTHLY
}

enum AdminRole {
  ADMIN
  SUPPORT
  EDITOR
}

enum NotificationTarget {
  ALL_USERS
  SUBSCRIPTION_TIER
  USER_TYPE
}

//////////////////////////////
// AUTH MODELS
//////////////////////////////

model UserToken {
  id        String    @id @default(uuid())
  token     String    @unique
  type      TokenType
  createdAt DateTime  @default(now())
  expiresAt DateTime
  isValid   Boolean   @default(true)

  userId String @unique
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, type])
}

model OtpVerification {
  id        String   @id @default(uuid())
  code      String
  purpose   String
  createdAt DateTime @default(now())
  expiresAt DateTime
  isUsed    Boolean  @default(false)

  userId String @unique
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)
}

//////////////////////////////
// USER & PROFILE
//////////////////////////////

model User {
  id         String  @id @default(uuid())
  email      String  @unique
  password   String
  isVerified Boolean @default(false)

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  profile             UserProfile?
  astrologicalProfile AstrologicalProfile?
  preferences         Preferences?
  subscription        Subscription?
  privacySettings     PrivacySettings?
  Lifestyle           Lifestyle?
  UserToken           UserToken?
  OtpVerification     OtpVerification?

  // Relations
  matches                  Match[]                   @relation("UserMatches")
  matchedWithMe            Match[]                   @relation("MatchedWithUser")
  sentMessages             Chat[]                    @relation("SentMessages")
  receivedMessages         Chat[]                    @relation("ReceivedMessages")
  sentSignals              EnergySignal[]            @relation("SentSignals")
  receivedSignals          EnergySignal[]            @relation("ReceivedSignals")
  hobbies                  Hobby[]                   @relation("UserHobbies")
  interests                Interest[]                @relation("UserInterests")
  activities               Activity[]                @relation("UserActivities")
  socialActivities         SocialActivity[]          @relation("UserSocialActivities")
  compatibilitySuggestions CompatibilitySuggestion[] @relation("UserCompatibilitySuggestions")
  suggestedForOthers       CompatibilitySuggestion[] @relation("SuggestedCompatibility")
  Update                   Update[]
  AppReview                AppReview[]
  Feedback                 Feedback[]
  Complaint                Complaint[]
  UserNotification         UserNotification[]
  UserImage                UserImage[]
  SocialActivity           SocialActivity[]
}

model UserProfile {
  id                 String   @id @default(uuid())
  fullName           String
  gender             String
  phoneNumber        String?  @unique
  dateOfBirth        DateTime
  sexualOrientation  String?
  ethnicity          String?
  personalityType    String?
  relationshipStatus String?
  educationLevel     String?
  registeredOn       DateTime @default(now())

  timeOfBirth      String?
  locationOfBirth  String?
  location         String?
  country          String?
  profileImage     String?
  images           String[]
  bio              String?
  zodiacPreference ZodiacSign?

  userId String @unique
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model UserImage {
  id        String   @id @default(uuid())
  url       String
  isPrimary Boolean  @default(false)
  caption   String?
  createdAt DateTime @default(now())

  userId String
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model AstrologicalProfile {
  id         String      @id @default(uuid())
  sunSign    ZodiacSign?
  moonSign   ZodiacSign?
  risingSign ZodiacSign?
  venusSign  ZodiacSign?
  marsSign   ZodiacSign?

  forMeToThrive   String?
  whatICanProvide String?

  userId String @unique
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model Preferences {
  id                 String              @id @default(uuid())
  soulmateBelief     Boolean?
  loveLanguages      LoveLanguage[]
  relationshipType   RelationshipType?
  sharedSpirituality Boolean?
  independenceInLove Boolean?
  compatibilityFocus CompatibilityFocus?

  userId String @unique
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model PrivacySettings {
  id             String  @id @default(uuid())
  profilePublic  Boolean @default(true)
  showLocation   Boolean @default(true)
  showZodiac     Boolean @default(true)
  showHobbies    Boolean @default(true)
  showInterests  Boolean @default(true)
  showActivities Boolean @default(true)
  showSocial     Boolean @default(true)

  userId String @unique
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)
}

//////////////////////////////
// SOCIAL & INTERACTION
//////////////////////////////

model Hobby {
  id        String   @id @default(uuid())
  name      String   @unique
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  users       User[]     @relation("UserHobbies")
  Lifestyle   Lifestyle? @relation(fields: [lifestyleId], references: [id])
  lifestyleId String?
}

model Interest {
  id        String   @id @default(uuid())
  name      String   @unique
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  users       User[]     @relation("UserInterests")
  Lifestyle   Lifestyle? @relation(fields: [lifestyleId], references: [id])
  lifestyleId String?
}

model Activity {
  id        String   @id @default(uuid())
  name      String   @unique
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  users       User[]     @relation("UserActivities")
  Lifestyle   Lifestyle? @relation(fields: [lifestyleId], references: [id])
  lifestyleId String?
}

model SocialActivity {
  id        String      @id @default(uuid())
  name      String      @unique
  section   AppSection?
  createdAt DateTime    @default(now())
  updatedAt DateTime    @updatedAt

  users  User[]  @relation("UserSocialActivities")
  User   User?   @relation(fields: [userId], references: [id])
  userId String?
}

model Lifestyle {
  id         String     @id @default(uuid())
  hobbies    Hobby[]
  interests  Interest[]
  activities Activity[]

  userId String @unique
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model Chat {
  id         String   @id @default(uuid())
  senderId   String
  receiverId String
  message    String
  timestamp  DateTime @default(now())

  sender   User @relation("SentMessages", fields: [senderId], references: [id], onDelete: Cascade)
  receiver User @relation("ReceivedMessages", fields: [receiverId], references: [id], onDelete: Cascade)
}

model EnergySignal {
  id        String   @id @default(uuid())
  type      String
  content   String
  createdAt DateTime @default(now())

  senderId   String
  receiverId String
  sender     User   @relation("SentSignals", fields: [senderId], references: [id], onDelete: Cascade)
  receiver   User   @relation("ReceivedSignals", fields: [receiverId], references: [id], onDelete: Cascade)

  acknowledged Boolean @default(false)
}

//////////////////////////////
// MATCHING & COMPATIBILITY
//////////////////////////////

model Match {
  id          String  @id @default(uuid())
  score       Int
  description String?

  compatibilityBreakdown Json?
  generatedAt            DateTime @default(now())
  isPerfect              Boolean  @default(false)

  userId String
  user   User   @relation("UserMatches", fields: [userId], references: [id], onDelete: Cascade)

  matchedUserId String
  matchedUser   User   @relation("MatchedWithUser", fields: [matchedUserId], references: [id], onDelete: Cascade)

  @@unique([userId, matchedUserId])
  @@index([score])
}

model CompatibilitySuggestion {
  id          String   @id @default(uuid())
  percentage  Int
  description String?
  generatedAt DateTime @default(now())

  userId String
  user   User   @relation("UserCompatibilitySuggestions", fields: [userId], references: [id], onDelete: Cascade)

  suggestedUserId String
  suggestedUser   User   @relation("SuggestedCompatibility", fields: [suggestedUserId], references: [id], onDelete: Cascade)

  @@unique([userId, suggestedUserId])
  @@index([percentage])
}

//////////////////////////////
// SUBSCRIPTION & PAYMENTS
//////////////////////////////

model SubscriptionPlan {
  id              String   @id @default(uuid())
  name            String   @unique
  description     String?
  price           Float?
  features        Json
  stripeProductId String?
  stripePriceId   String?
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  subscriptions Subscription[]
  Notification  Notification[]
}

model Subscription {
  id     String @id @default(uuid())
  userId String @unique
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)

  planId String
  plan   SubscriptionPlan @relation(fields: [planId], references: [id], onDelete: Cascade)

  price        Float?
  nextBilling  DateTime?
  billingCycle BillingCycle @default(MONTHLY)
}

//////////////////////////////
// USER FEEDBACK & SUPPORT
//////////////////////////////

model Update {
  id        String          @id @default(uuid())
  frequency UpdateFrequency
  title     String?
  content   String?
  createdAt DateTime        @default(now())

  breakdowns UpdateBreakdown[]

  userId String
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model UpdateBreakdown {
  id          String        @id @default(uuid())
  category    AstroCategory
  description String
  updateId    String
  update      Update        @relation(fields: [updateId], references: [id], onDelete: Cascade)
}

model AppReview {
  id        String   @id @default(uuid())
  rating    Int
  comment   String?
  createdAt DateTime @default(now())

  userId String
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
}

model Feedback {
  id        String   @id @default(uuid())
  message   String
  createdAt DateTime @default(now())

  userId String
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
}

model Complaint {
  id          String   @id @default(uuid())
  subject     String
  description String
  status      String   @default("Pending")
  createdAt   DateTime @default(now())

  userId String
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, status])
}

//////////////////////////////
// CONTENT & LEGAL
//////////////////////////////

model PrivacyPolicy {
  id        String   @id @default(uuid())
  version   String
  content   String
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model TermsAndConditions {
  id        String   @id @default(uuid())
  version   String
  content   String
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model ContentPage {
  id        String   @id @default(uuid())
  title     String
  type      PageType @unique
  content   String
  isActive  Boolean  @default(true)
  version   String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  adminId String?
  admin   Admin?  @relation(fields: [adminId], references: [id])
}

model Tooltip {
  id        String   @id @default(uuid())
  category  String
  key       String   @unique
  text      String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model Blog {
  id          String   @id @default(uuid())
  title       String
  content     String
  slug        String   @unique
  image       String?
  tags        String[]
  isPublished Boolean  @default(false)

  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
  publishedAt DateTime?

  adminId String
  admin   Admin  @relation(fields: [adminId], references: [id], onDelete: Cascade)
}

//////////////////////////////
// MEDIA
//////////////////////////////

model Media {
  id         String   @id @default(uuid())
  fileUrl    String?
  fileType   String
  publicId   String?
  uploadedAt DateTime @default(now())
}

//////////////////////////////
// ADMIN & MANAGEMENT
//////////////////////////////

model Admin {
  id        String    @id @default(uuid())
  fullName  String
  email     String    @unique
  password  String
  role      AdminRole @default(ADMIN)
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt

  profile       AdminProfile?
  createdBy     String?
  creator       Admin?          @relation("AdminCreator", fields: [createdBy], references: [id])
  subAdmins     Admin[]         @relation("AdminCreator")
  Notification  Notification[]
  Blog          Blog[]
  AdminAuditLog AdminAuditLog[]
  ContentPage   ContentPage[]
}

model AdminProfile {
  id      String  @id @default(uuid())
  bio     String?
  avatar  String?
  phone   String?
  address String?
  country String?

  adminId String @unique
  admin   Admin  @relation(fields: [adminId], references: [id], onDelete: Cascade)
}

model Notification {
  id        String   @id @default(uuid())
  title     String
  message   String
  createdAt DateTime @default(now())

  targetType         NotificationTarget
  subscriptionTierId String?
  subscriptionTier   SubscriptionPlan?  @relation(fields: [subscriptionTierId], references: [id])
  userType           String?

  adminId String?
  admin   Admin?  @relation(fields: [adminId], references: [id])

  recipients UserNotification[]
}

model UserNotification {
  id          String   @id @default(uuid())
  isRead      Boolean  @default(false)
  deliveredAt DateTime @default(now())

  userId String
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)

  notificationId String
  notification   Notification @relation(fields: [notificationId], references: [id], onDelete: Cascade)

  @@unique([userId, notificationId])
}

model AdminAuditLog {
  id        String   @id @default(uuid())
  action    String
  details   String?
  ipAddress String?
  createdAt DateTime @default(now())

  adminId String
  admin   Admin  @relation(fields: [adminId], references: [id], onDelete: Cascade)

  @@index([adminId, action])
}
