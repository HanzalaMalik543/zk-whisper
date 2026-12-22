import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, InvestigationStatus } from "@prisma/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

const INVESTIGATION_STATUSES = [
  "PENDING",
  "INVESTIGATING",
  "RESOLVED",
  "DISMISSED",
] as const;

const updateReportSchema = z.object({
  status: z.enum(INVESTIGATION_STATUSES),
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

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { id } = await params;

    const body = await request.json();
    const validation = updateReportSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Invalid request", details: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { status } = validation.data;

    const existingReport = await prisma.reportIndex.findUnique({
      where: { id },
      select: { organizationId: true },
    });

    if (!existingReport) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    if (existingReport.organizationId !== session.orgId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const updatedReport = await prisma.reportIndex.update({
      where: { id },
      data: { investigationStatus: status as InvestigationStatus },
      select: {
        id: true,
        reportId: true,
        category: true,
        title: true,
        content: true,
        investigationStatus: true,
        submittedAt: true,
      },
    });

    logger.info("Report status updated", {
      reportId: id,
      newStatus: status,
    });

    return NextResponse.json({
      report: {
        id: updatedReport.id,
        reportNumber: updatedReport.reportId.toString(),
        category: updatedReport.category,
        title: updatedReport.title,
        content: updatedReport.content,
        status: updatedReport.investigationStatus,
        submittedAt: updatedReport.submittedAt.toISOString(),
      },
    });
  } catch (error) {
    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in PATCH /api/company-admin/reports/[id]", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json(
        { error: "Database connection error" },
        { status: 500 }
      );
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in PATCH /api/company-admin/reports/[id]", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in PATCH /api/company-admin/reports/[id]", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
