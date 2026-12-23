import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, InvestigationStatus, ReportSeverity, ReportCategory } from "@prisma/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

const querySchema = z.object({
  range: z.enum(["7d", "30d", "90d", "all"]).default("30d"),
});

interface StatusCount {
  status: InvestigationStatus;
  count: number;
}

interface SeverityCount {
  severity: ReportSeverity;
  count: number;
}

interface CategoryCount {
  category: ReportCategory;
  count: number;
}

interface DailyTrend {
  date: string;
  count: number;
}

interface AnalyticsKPIs {
  totalReports: number;
  openReports: number;
  investigatingReports: number;
  resolvedReports: number;
  criticalHighOpen: number;
  avgResolutionHours: number;
}

interface AnalyticsResponse extends AnalyticsKPIs {
  byStatus: StatusCount[];
  bySeverity: SeverityCount[];
  byCategory: CategoryCount[];
  dailyTrend: DailyTrend[];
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

function getRangeStartDate(range: string): Date | null {
  const now = new Date();
  switch (range) {
    case "7d":
      return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    case "30d":
      return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    case "90d":
      return new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    case "all":
    default:
      return null;
  }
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
      return 30;
  }
}

function generateDateRange(startDate: Date, days: number): string[] {
  const dates: string[] = [];
  const current = new Date(startDate);
  for (let i = 0; i < days; i++) {
    dates.push(current.toISOString().split("T")[0]);
    current.setDate(current.getDate() + 1);
  }
  return dates;
}

export async function GET(request: NextRequest): Promise<NextResponse<AnalyticsResponse | { error: string }>> {
  try {
    const session = await getSessionFromCookies();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.role !== "COMPANY_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!session.orgId) {
      return NextResponse.json({ error: "No organization associated" }, { status: 403 });
    }

    const searchParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const validation = querySchema.safeParse(searchParams);

    if (!validation.success) {
      return NextResponse.json({ error: "Invalid query parameters" }, { status: 400 });
    }

    const { range } = validation.data;
    const rangeStart = getRangeStartDate(range);

    const baseWhere: Prisma.ReportIndexWhereInput = {
      organizationId: session.orgId,
      ...(rangeStart && { submittedAt: { gte: rangeStart } }),
    };

    const [
      totalReports,
      openReports,
      investigatingReports,
      resolvedReports,
      criticalHighOpen,
      statusGroups,
      severityGroups,
      categoryGroups,
      resolvedReportsData,
      dailyReports,
    ] = await Promise.all([
      prisma.reportIndex.count({ where: baseWhere }),
      prisma.reportIndex.count({
        where: {
          ...baseWhere,
          investigationStatus: { in: [InvestigationStatus.PENDING, InvestigationStatus.UNDER_REVIEW] },
        },
      }),
      prisma.reportIndex.count({
        where: { ...baseWhere, investigationStatus: InvestigationStatus.INVESTIGATING },
      }),
      prisma.reportIndex.count({
        where: { ...baseWhere, investigationStatus: InvestigationStatus.RESOLVED },
      }),
      prisma.reportIndex.count({
        where: {
          ...baseWhere,
          severity: { in: [ReportSeverity.CRITICAL, ReportSeverity.HIGH] },
          investigationStatus: {
            in: [InvestigationStatus.PENDING, InvestigationStatus.UNDER_REVIEW, InvestigationStatus.INVESTIGATING],
          },
        },
      }),
      prisma.reportIndex.groupBy({
        by: ["investigationStatus"],
        where: baseWhere,
        _count: { id: true },
      }),
      prisma.reportIndex.groupBy({
        by: ["severity"],
        where: baseWhere,
        _count: { id: true },
      }),
      prisma.reportIndex.groupBy({
        by: ["category"],
        where: baseWhere,
        _count: { id: true },
      }),
      prisma.reportIndex.findMany({
        where: {
          ...baseWhere,
          investigationStatus: InvestigationStatus.RESOLVED,
        },
        select: {
          submittedAt: true,
          lastActivityAt: true,
        },
      }),
      prisma.reportIndex.findMany({
        where: baseWhere,
        select: { submittedAt: true },
      }),
    ]);

    let avgResolutionHours = 0;
    if (resolvedReportsData.length > 0) {
      const totalHours = resolvedReportsData.reduce((sum, report) => {
        const resolutionMs = report.lastActivityAt.getTime() - report.submittedAt.getTime();
        return sum + resolutionMs / (1000 * 60 * 60);
      }, 0);
      avgResolutionHours = Math.round((totalHours / resolvedReportsData.length) * 100) / 100;
    }

    const byStatus: StatusCount[] = Object.values(InvestigationStatus).map((status) => ({
      status,
      count: statusGroups.find((g) => g.investigationStatus === status)?._count.id || 0,
    }));

    const bySeverity: SeverityCount[] = Object.values(ReportSeverity).map((severity) => ({
      severity,
      count: severityGroups.find((g) => g.severity === severity)?._count.id || 0,
    }));

    const byCategory: CategoryCount[] = Object.values(ReportCategory).map((category) => ({
      category,
      count: categoryGroups.find((g) => g.category === category)?._count.id || 0,
    }));

    const dailyCountMap = new Map<string, number>();
    dailyReports.forEach((report) => {
      const date = report.submittedAt.toISOString().split("T")[0];
      dailyCountMap.set(date, (dailyCountMap.get(date) || 0) + 1);
    });

    let dailyTrend: DailyTrend[];
    if (range === "all") {
      dailyTrend = Array.from(dailyCountMap.entries())
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date));
    } else {
      const days = getDaysInRange(range);
      const startDate = getRangeStartDate(range) || new Date();
      const dateRange = generateDateRange(startDate, days);
      dailyTrend = dateRange.map((date) => ({
        date,
        count: dailyCountMap.get(date) || 0,
      }));
    }

    return NextResponse.json({
      totalReports,
      openReports,
      investigatingReports,
      resolvedReports,
      criticalHighOpen,
      avgResolutionHours,
      byStatus,
      bySeverity,
      byCategory,
      dailyTrend,
    });
  } catch (error) {
    if (isNextjsDynamicBailout(error)) {
      throw error;
    }

    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in GET /api/company-admin/analytics", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json({ error: "Database connection error" }, { status: 500 });
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in GET /api/company-admin/analytics", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in GET /api/company-admin/analytics", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
