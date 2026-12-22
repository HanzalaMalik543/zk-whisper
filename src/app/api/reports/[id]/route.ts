import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

const uuidSchema = z.string().uuid("Invalid report ID format");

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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const validation = uuidSchema.safeParse(id);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Invalid report ID format" },
        { status: 400 }
      );
    }

    const report = await prisma.reportIndex.findUnique({
      where: { id: validation.data },
      select: {
        id: true,
        reportId: true,
        category: true,
        investigationStatus: true,
        submittedAt: true,
      },
    });

    if (!report) {
      return NextResponse.json(
        { error: "Report not found" },
        { status: 404 }
      );
    }

    logger.info("Report status retrieved", { reportId: report.id });

    return NextResponse.json({
      reportId: report.id,
      reportNumber: report.reportId.toString(),
      category: report.category,
      status: report.investigationStatus,
      submittedAt: report.submittedAt.toISOString(),
    });
  } catch (error) {
    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in GET /api/reports/[id]", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json(
        { error: "Database connection error" },
        { status: 500 }
      );
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in GET /api/reports/[id]", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in GET /api/reports/[id]", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}