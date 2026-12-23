import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

const uuidSchema = z.string().uuid("Invalid report ID format");

interface TimelineEntry {
  createdAt: string;
  fromStatus: string | null;
  toStatus: string;
  publicNote: string | null;
}

interface TimelineResponse {
  status: string;
  severity: string;
  submittedAt: string;
  lastActivityAt: string;
  chatEnabled: boolean;
  timeline: TimelineEntry[];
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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse<TimelineResponse | { error: string }>> {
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
        investigationStatus: true,
        severity: true,
        submittedAt: true,
        lastActivityAt: true,
        replyTokenHash: true,
        statusHistory: {
          select: {
            createdAt: true,
            fromStatus: true,
            toStatus: true,
            publicNote: true,
          },
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    });

    if (!report) {
      return NextResponse.json(
        { error: "Report not found" },
        { status: 404 }
      );
    }

    const timeline: TimelineEntry[] = report.statusHistory.map((entry) => ({
      createdAt: entry.createdAt.toISOString(),
      fromStatus: entry.fromStatus,
      toStatus: entry.toStatus,
      publicNote: entry.publicNote,
    }));

    const response: TimelineResponse = {
      status: report.investigationStatus,
      severity: report.severity,
      submittedAt: report.submittedAt.toISOString(),
      lastActivityAt: report.lastActivityAt.toISOString(),
      chatEnabled: report.replyTokenHash !== null,
      timeline,
    };

    logger.info("Report timeline retrieved", { reportId: report.id });

    return NextResponse.json(response);
  } catch (error) {
    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in GET /api/reports/[id]/timeline", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json(
        { error: "Database connection error" },
        { status: 500 }
      );
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in GET /api/reports/[id]/timeline", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in GET /api/reports/[id]/timeline", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
