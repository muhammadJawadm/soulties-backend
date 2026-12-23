import prisma from "../prisma/client.js";
import { successResponse, errorResponse } from "../utils/response.util.js";

/**
 * Get dashboard stats
 * Aggregated metrics for the admin dashboard
 */

export const getDashboardStats = async (_req, res) => {
  try {
    // ----------- TIME BOUNDS -----------
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    // ----------- USERS -----------
    const [totalUsers, newUsers, activeUsers] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { createdAt: { gte: startOfMonth } } }),
      prisma.user.count({ where: { lastActiveAt: { gte: thirtyDaysAgo } } }),
    ]);

    // ----------- REVENUE -----------
    // Monthly recurring revenue = sum of the plan price of every currently-active subscription
    const activeSubs = await prisma.subscription.findMany({
      where: { planStatus: "ACTIVE", OR: [{ expirationDate: null }, { expirationDate: { gt: new Date() } }] },
      select: { plan: { select: { name: true, price: true } } },
    });
    const revenue = activeSubs.reduce((sum, s) => sum + (parseFloat(s.plan?.price) || 0), 0);

    // ----------- ENGAGEMENT -----------
    const userEngagement = totalUsers
      ? `${Math.min((activeUsers / totalUsers) * 100, 100).toFixed(1)}%`
      : "0%";

    // ----------- DEMOGRAPHICS -----------
    const zodiacRaw = await prisma.astrologicalProfile.groupBy({
      by: ["sunSign"],
      _count: { sunSign: true },
    });
    const zodiac = {
      labels: zodiacRaw.map((z) => z.sunSign),
      series: zodiacRaw.map((z) => z._count.sunSign),
    };

    const genderRaw = await prisma.userProfile.groupBy({
      by: ["gender"],
      _count: { gender: true },
    });
    const genders = {
      labels: genderRaw.map((g) => g.gender || "Other"),
      series: genderRaw.map((g) => g._count.gender),
    };

    const countryRaw = await prisma.userProfile.groupBy({
      by: ["country"],
      _count: { country: true },
    });
    const countries = {
      labels: countryRaw.map((c) => c.country || "Unknown"),
      series: countryRaw.map((c) => c._count.country),
    };

    // --- MATCH GROWTH 10 MONTHS ---
    const totalMatches = await prisma.match.count();
    const connectedMatches = await prisma.match.count({ where: { status: "CONNECTED" } });
    // Each connection is stored in both directions, so a pair counts once
    const connectedPairs = Math.floor(connectedMatches / 2);
    const matchSuccessRate = totalMatches ? Number(((connectedMatches / totalMatches) * 100).toFixed(1)) : 0;
    const perfectMatches = await prisma.match.count({
      where: { score: { gte: 90 } },
    });
    const avgCompatibilityAgg = await prisma.match.aggregate({
      _avg: { score: true },
    });
    const avgCompatibility = avgCompatibilityAgg._avg.score || 0;

    const matchMonths = Array.from({ length: 10 }).map((_, i) => {
      const d = new Date();
      d.setMonth(d.getMonth() - (9 - i));
      return d;
    });

    const matchGrowthData = await Promise.all(
      matchMonths.map(async (monthStart) => {
        const monthEnd = new Date(monthStart);
        monthEnd.setMonth(monthEnd.getMonth() + 1);
        return prisma.match.count({
          where: { generatedAt: { gte: monthStart, lt: monthEnd } },
        });
      })
    );

    const matchLabels = matchMonths.map((d) =>
      d.toLocaleString("default", { month: "short" })
    );

    const matches = {
      totalMatches,
      connectedPairs,
      matchSuccessRate,
      perfectMatches,
      avgCompatibility: avgCompatibility.toFixed(1),
      mostCommonCompatibilityFocus:
        (
          await prisma.preferences.groupBy({
            by: ["compatibilityFocus"],
            _count: { compatibilityFocus: true },
            orderBy: { _count: { compatibilityFocus: "desc" } },
            take: 1,
          })
        )[0]?.compatibilityFocus || "LongTerm",
      growth: { labels: matchLabels, data: matchGrowthData },
    };

    // ----------- SUBSCRIPTIONS -----------
    const byPlan = new Map();
    for (const s of activeSubs) {
      const name = s.plan?.name || "Unknown";
      const row = byPlan.get(name) || { count: 0, revenue: 0 };
      row.count += 1;
      row.revenue += parseFloat(s.plan?.price) || 0;
      byPlan.set(name, row);
    }
    const planRows = [...byPlan.entries()];
    const subscriptions = {
      totalSubscriptions: await prisma.subscription.count(),
      activePlans: activeSubs.length,
      revenueByPlan: {
        labels: planRows.map(([name]) => name),
        series: planRows.map(([, v]) => Number(v.revenue.toFixed(2))),
      },
      mostPopular: planRows.sort((a, b) => b[1].count - a[1].count)[0]?.[0] || "Free",
    };

    // ----------- LIFESTYLE -----------
    const [topHobbies, topInterests, topActivities] = await Promise.all([
      prisma.hobby.groupBy({
        by: ["name"],
        _count: { name: true },
        orderBy: { _count: { name: "desc" } },
        take: 5,
      }),
      prisma.interest.groupBy({
        by: ["name"],
        _count: { name: true },
        orderBy: { _count: { name: "desc" } },
        take: 5,
      }),
      prisma.activity.groupBy({
        by: ["name"],
        _count: { name: true },
        orderBy: { _count: { name: "desc" } },
        take: 5,
      }),
    ]);
    const lifestyle = {
      topHobbies: {
        labels: topHobbies.map((h) => h.name),
        series: topHobbies.map((h) => h._count.name),
      },
      topInterests: {
        labels: topInterests.map((i) => i.name),
        series: topInterests.map((i) => i._count.name),
      },
      topActivities: {
        labels: topActivities.map((a) => a.name),
        series: topActivities.map((a) => a._count.name),
      },
    };

    // ----------- RECENT ADMIN ACTIVITY -----------
    const recentActivities = await prisma.adminAuditLog.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        action: true,
        details: true,
        createdAt: true,
        admin: { select: { fullName: true } },
      },
    });

    // ----------- USER GROWTH 10 MONTHS -----------
    const months = Array.from({ length: 10 }).map((_, i) => {
      const d = new Date();
      d.setMonth(d.getMonth() - (9 - i));
      return d;
    });

    const userGrowth = await Promise.all(
      months.map(async (monthStart) => {
        const monthEnd = new Date(monthStart);
        monthEnd.setMonth(monthEnd.getMonth() + 1);
        const count = await prisma.user.count({
          where: { createdAt: { gte: monthStart, lt: monthEnd } },
        });
        return count;
      })
    );

    const monthLabels = months.map((d) =>
      d.toLocaleString("default", { month: "short" })
    );

    // ----------- REVIEWS & FEEDBACK -----------
    const [totalReviews, avgRatingAgg, totalFeedbacks, pendingComplaints] =
      await Promise.all([
        prisma.appReview.count(),
        prisma.appReview.aggregate({ _avg: { rating: true } }),
        prisma.feedback.count(),
        prisma.complaint.count({ where: { status: "Pending" } }),
      ]);

    // ----------- SAFETY -----------
    const [openReports, totalReports, suspendedUsers, bannedUsers, pendingVerifications, reportsByReason] = await Promise.all([
      prisma.userReport.count({ where: { status: { in: ["OPEN", "REVIEWING"] } } }),
      prisma.userReport.count(),
      prisma.user.count({ where: { status: "SUSPENDED" } }),
      prisma.user.count({ where: { status: "BANNED" } }),
      prisma.verificationRequest.count({ where: { status: "PENDING" } }),
      prisma.userReport.groupBy({ by: ["reason"], _count: { reason: true } }),
    ]);
    const safety = {
      openReports,
      totalReports,
      suspendedUsers,
      bannedUsers,
      pendingVerifications,
      reportsByReason: {
        labels: reportsByReason.map((r) => r.reason),
        series: reportsByReason.map((r) => r._count.reason),
      },
    };

    const reviewsAndFeedback = {
      totalReviews,
      averageRating: avgRatingAgg._avg.rating
        ? avgRatingAgg._avg.rating.toFixed(1)
        : 0,
      totalFeedbacks,
      pendingComplaints,
    };

    // ----------- COMMUNICATION METRICS -----------
    const [totalChats, totalMessages, activeConversations] = await Promise.all([
      Promise.resolve(connectedPairs),
      prisma.chat.count(),
      prisma.chat
        .groupBy({
          by: ["senderId"],
          _count: { senderId: true },
        })
        .then((groups) => groups.length),
    ]);

    const totalUsersForMessages = await prisma.user.count();
    const avgMessagesPerUser = totalUsersForMessages
      ? (totalMessages / totalUsersForMessages).toFixed(1)
      : 0;

    const energySignalsRaw = await prisma.energySignal.groupBy({
      by: ["type"],
      _count: { type: true },
    });
    const energySignals = {
      labels: energySignalsRaw.map((e) => e.type),
      series: energySignalsRaw.map((e) => e._count.type),
    };

    const comms = {
      totalChats,
      activeConversations,
      avgMessagesPerUser,
      energySignals,
    };

    // ----------- FINAL RESPONSE -----------
    return successResponse(
      res,
      {
        totalUsers,
        newUsers,
        activeUsers,
        revenue,
        userEngagement,
        userGrowth: { labels: monthLabels, data: userGrowth },
        zodiac,
        genders,
        countries,
        matches,
        subscriptions,
        lifestyle,
        reviewsAndFeedback,
        safety,
        comms,
        recentActivities: recentActivities.map((r) => ({
          admin: r.admin?.fullName || "Admin",
          action: r.action,
          details: r.details,
          timeAgo: r.createdAt,
        })),
      },
      "Dashboard stats fetched successfully"
    );
  } catch (err) {
    console.error(err);
    return errorResponse(res, "Failed to fetch dashboard stats");
  }
};
