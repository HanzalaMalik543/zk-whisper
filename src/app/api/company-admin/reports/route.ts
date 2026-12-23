import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, InvestigationStatus, ReportSeverity, ReportCategory } from "@prisma/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

const querySchema = z.object({
  search: z.string().optional(),
  status: z.nativeEnum(InvestigationStatus).optional(),
  severity: z.nativeEnum(ReportSeverity).optional(),
  category: z.nativeEnum(ReportCategory).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  sort: z.enum(["newest", "severity", "activity"]).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

interface ReportItem {
  id: string;
  reportNumber: string;
  category: ReportCategory;
  title: string;
  content: string;
  status: InvestigationStatus;
  severity: ReportSeverity;
  submittedAt: string;
  lastActivityAt: string;
  messageCount: number;
}

interface ReportsResponse {
  items: ReportItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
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

const severityOrder: Record<ReportSeverity, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

export async function GET(request: NextRequest): Promise<NextResponse<ReportsResponse | { error: string }>> {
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
      return NextResponse.json(
        { error: "Invalid query parameters" },
        { status: 400 }
      );
    }

    const { search, status, severity, category, from, to, sort, page, limit } = validation.data;

    const where: Prisma.ReportIndexWhereInput = {
      organizationId: session.orgId,
    };

    if (search) {
      const numericSearch = parseInt(search, 10);
      if (!isNaN(numericSearch)) {
        where.OR = [
          { title: { contains: search, mode: "insensitive" } },
          { reportId: numericSearch },
        ];
      } else {
        where.title = { contains: search, mode: "insensitive" };
      }
    }

    if (status) {
      where.investigationStatus = status;
    }

    if (severity) {
      where.severity = severity;
    }

    if (category) {
      where.category = category;
    }

    if (from || to) {
      where.submittedAt = {};
      if (from) {
        where.submittedAt.gte = new Date(from);
      }
      if (to) {
        where.submittedAt.lte = new Date(to);
      }
    }

    let orderBy: Prisma.ReportIndexOrderByWithRelationInput[];
    switch (sort) {
      case "severity":
        orderBy = [{ severity: "asc" }, { submittedAt: "desc" }];
        break;
      case "activity":
        orderBy = [{ lastActivityAt: "desc" }];
        break;
      case "newest":
      default:
        orderBy = [{ submittedAt: "desc" }];
        break;
    }

    const [reports, total] = await Promise.all([
      prisma.reportIndex.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          reportId: true,
          category: true,
          title: true,
          content: true,
          investigationStatus: true,
          severity: true,
          submittedAt: true,
          lastActivityAt: true,
          _count: {
            select: { messages: true },
          },
        },
      }),
      prisma.reportIndex.count({ where }),
    ]);

    let sortedReports = reports;
    if (sort === "severity") {
      sortedReports = [...reports].sort((a, b) => {
        const diff = severityOrder[a.severity] - severityOrder[b.severity];
        if (diff !== 0) return diff;
        return b.submittedAt.getTime() - a.submittedAt.getTime();
      });
    }

    const items: ReportItem[] = sortedReports.map((report) => ({
      id: report.id,
      reportNumber: report.reportId.toString(),
      category: report.category,
      title: report.title,
      content: report.content,
      status: report.investigationStatus,
      severity: report.severity,
      submittedAt: report.submittedAt.toISOString(),
      lastActivityAt: report.lastActivityAt.toISOString(),
      messageCount: report._count.messages,
    }));

    return NextResponse.json({
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    if (isNextjsDynamicBailout(error)) {
      throw error;
    }

    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in GET /api/company-admin/reports", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json(
        { error: "Database connection error" },
        { status: 500 }
      );
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in GET /api/company-admin/reports", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in GET /api/company-admin/reports", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
