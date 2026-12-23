import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, OrgStatus } from "@prisma/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

const querySchema = z.object({
  range: z.enum(["7d", "30d", "90d", "all"]).default("30d"),
});

interface OrgTrend {
  date: string;
  count: number;
}

interface ReportTrend {
  date: string;
  count: number;
}

interface SuperAdminKPIs {
  totalOrgs: number;
  activeOrgs: number;
  pausedOrgs: number;
  totalReports: number;
  reportsLast30d: number;
  activeInvites: number;
}

interface SuperAdminAnalyticsResponse extends SuperAdminKPIs {
  orgsTrend: OrgTrend[];
  platformReportTrend: ReportTrend[];
}

function isPrismaError(
  error: unknown
): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError;
}

function isPrismaConnectionError(
  error: unknown
): error is Prisma.PrismaClientInitializationError {
  return error instanceof Prisma.PrismaClientInitializationError;
}

function isNextjsDynamicBailout(error: unknown): boolean {
  return (
    error instanceof Error &&
    "digest" in error &&
    typeof (error as { digest?: string }).digest === "string"
  );
}

function getTodayUtcMidnight(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function getRangeStartDate(range: string): Date | null {
  const days = getDaysInRange(range);
  if (days === 0) {
    return null;
  }
  const todayUtc = getTodayUtcMidnight();
  return new Date(todayUtc.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
}

function getDaysInRange(range: string): number {
  switch (range) {
    case "7d":
      return 7;
    case "30d":
      return 30;
    case "90d":
      return 90;
    default:
      return 0;
  }
}

function generateDateRange(days: number): string[] {
  const dates: string[] = [];
  const todayUtc = getTodayUtcMidnight();
  const startTime = todayUtc.getTime() - (days - 1) * 24 * 60 * 60 * 1000;
  for (let i = 0; i < days; i++) {
    const d = new Date(startTime + i * 24 * 60 * 60 * 1000);
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    dates.push(`${year}-${month}-${day}`);
  }
  return dates;
}

export async function GET(request: NextRequest): Promise<NextResponse<SuperAdminAnalyticsResponse | { error: string }>> {
  try {
    const session = await getSessionFromCookies();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const searchParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const validation = querySchema.safeParse(searchParams);

    if (!validation.success) {
      return NextResponse.json({ error: "Invalid query parameters" }, { status: 400 });
    }

    const { range } = validation.data;
    const rangeStart = getRangeStartDate(range);
    const thirtyDayRangeStart = getRangeStartDate("30d");

    const [
      totalOrgs,
      activeOrgs,
      pausedOrgs,
      totalReports,
      reportsLast30d,
      activeInvites,
      orgsInRange,
      reportsInRange,
    ] = await Promise.all([
      prisma.organization.count(),
      prisma.organization.count({ where: { status: OrgStatus.ACTIVE } }),
      prisma.organization.count({ where: { status: OrgStatus.SUSPENDED } }),
      prisma.reportIndex.count(),
      prisma.reportIndex.count({ where: thirtyDayRangeStart ? { submittedAt: { gte: thirtyDayRangeStart } } : undefined }),
      prisma.inviteCode.count({
        where: {
          isUsed: false,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
      }),
      prisma.organization.findMany({
        where: rangeStart ? { createdAt: { gte: rangeStart } } : undefined,
        select: { createdAt: true },
      }),
      prisma.reportIndex.findMany({
        where: rangeStart ? { submittedAt: { gte: rangeStart } } : undefined,
        select: { submittedAt: true },
      }),
    ]);

    const orgCountMap = new Map<string, number>();
    orgsInRange.forEach((org) => {
      const d = org.createdAt;
      const year = d.getUTCFullYear();
      const month = String(d.getUTCMonth() + 1).padStart(2, "0");
      const day = String(d.getUTCDate()).padStart(2, "0");
      const date = `${year}-${month}-${day}`;
      orgCountMap.set(date, (orgCountMap.get(date) || 0) + 1);
    });

    const reportCountMap = new Map<string, number>();
    reportsInRange.forEach((report) => {
      const d = report.submittedAt;
      const year = d.getUTCFullYear();
      const month = String(d.getUTCMonth() + 1).padStart(2, "0");
      const day = String(d.getUTCDate()).padStart(2, "0");
      const date = `${year}-${month}-${day}`;
      reportCountMap.set(date, (reportCountMap.get(date) || 0) + 1);
    });

    let orgsTrend: OrgTrend[];
    let platformReportTrend: ReportTrend[];

    if (range === "all") {
      orgsTrend = Array.from(orgCountMap.entries())
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date));
      platformReportTrend = Array.from(reportCountMap.entries())
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date));
    } else {
      const days = getDaysInRange(range);
      const dateRange = generateDateRange(days);
      orgsTrend = dateRange.map((date) => ({
        date,
        count: orgCountMap.get(date) || 0,
      }));
      platformReportTrend = dateRange.map((date) => ({
        date,
        count: reportCountMap.get(date) || 0,
      }));
    }

    return NextResponse.json({
      totalOrgs,
      activeOrgs,
      pausedOrgs,
      totalReports,
      reportsLast30d,
      activeInvites,
      orgsTrend,
      platformReportTrend,
    });
  } catch (error) {
    if (isNextjsDynamicBailout(error)) {
      throw error;
    }

    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in GET /api/super-admin/analytics", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json({ error: "Database connection error" }, { status: 500 });
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in GET /api/super-admin/analytics", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in GET /api/super-admin/analytics", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
