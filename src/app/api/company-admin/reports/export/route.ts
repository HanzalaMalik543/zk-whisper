import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, InvestigationStatus, ReportSeverity, ReportCategory } from "@prisma/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { buildCsv, csvHeaders } from "@/lib/csv";
import {
  writeAuditLog,
  AuditAction,
  AuditActorRole,
  AuditTargetType,
} from "@/lib/audit";

const MAX_EXPORT_ROWS = 5000;

const querySchema = z.object({
  search: z.string().optional(),
  status: z.nativeEnum(InvestigationStatus).optional(),
  severity: z.nativeEnum(ReportSeverity).optional(),
  category: z.nativeEnum(ReportCategory).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  sort: z.enum(["newest", "severity", "activity"]).default("newest"),
});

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

export async function GET(request: NextRequest): Promise<NextResponse> {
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

    const orgId = session.orgId;

    const searchParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const validation = querySchema.safeParse(searchParams);

    if (!validation.success) {
      return NextResponse.json({ error: "Invalid query parameters" }, { status: 400 });
    }

    const { search, status, severity, category, from, to, sort } = validation.data;

    const where: Prisma.ReportIndexWhereInput = {
      organizationId: orgId,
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

    const reports = await prisma.reportIndex.findMany({
      where,
      orderBy,
      take: MAX_EXPORT_ROWS,
      select: {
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
    });

    let sortedReports = reports;
    if (sort === "severity") {
      sortedReports = [...reports].sort((a, b) => {
        const diff = severityOrder[a.severity] - severityOrder[b.severity];
        if (diff !== 0) return diff;
        return b.submittedAt.getTime() - a.submittedAt.getTime();
      });
    }

    const headers = [
      "Report Number",
      "Category",
      "Title",
      "Content",
      "Status",
      "Severity",
      "Submitted At",
      "Last Activity",
      "Message Count",
    ];

    const rows = sortedReports.map((report) => [
      report.reportId.toString(),
      report.category,
      report.title,
      report.content,
      report.investigationStatus,
      report.severity,
      report.submittedAt.toISOString(),
      report.lastActivityAt.toISOString(),
      report._count.messages,
    ]);

    const filterMetadata: Record<string, string | number> = {
      sort,
    };
    if (search) filterMetadata.search = search;
    if (status) filterMetadata.status = status;
    if (severity) filterMetadata.severity = severity;
    if (category) filterMetadata.category = category;
    if (from) filterMetadata.from = from;
    if (to) filterMetadata.to = to;

    await prisma.$transaction(async (tx) => {
      await writeAuditLog(tx, {
        actorWallet: session.wallet,
        actorRole: AuditActorRole.COMPANY_ADMIN,
        action: AuditAction.REPORT_EXPORTED,
        targetType: AuditTargetType.EXPORT,
        targetId: orgId,
        orgId: orgId,
        metadata: {
          rowCount: sortedReports.length,
          ...filterMetadata,
        },
      });
    });

    const csvContent = buildCsv(headers, rows);
    const dateStr = new Date().toISOString().split("T")[0];
    const filename = "reports-export-" + dateStr + ".csv";

    return new NextResponse(csvContent, {
      status: 200,
      headers: csvHeaders(filename) as HeadersInit,
    });
  } catch (error) {
    if (isNextjsDynamicBailout(error)) {
      throw error;
    }

    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in GET /api/company-admin/reports/export", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json({ error: "Database connection error" }, { status: 500 });
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in GET /api/company-admin/reports/export", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in GET /api/company-admin/reports/export", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
