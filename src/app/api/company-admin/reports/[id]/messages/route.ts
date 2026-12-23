import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, AuditAction, AuditActorRole, AuditTargetType } from "@prisma/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { writeAuditLog } from "@/lib/audit";
import { chatMessageSchema } from "@/lib/validators/v11";

interface TimelineEntry {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  changedByRole: string;
  publicNote: string | null;
  createdAt: string;
}

interface MessageEntry {
  id: string;
  senderRole: string;
  body: string;
  createdAt: string;
}

interface ReportDetailResponse {
  report: {
    id: string;
    reportNumber: string;
    title: string;
    content: string;
    category: string;
    status: string;
    severity: string;
    submittedAt: string;
    lastActivityAt: string;
  };
  timeline: TimelineEntry[];
  messages: MessageEntry[];
  chatEnabled: boolean;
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

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse<ReportDetailResponse | { error: string }>> {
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

    const report = await prisma.reportIndex.findUnique({
      where: { id },
      select: {
        id: true,
        reportId: true,
        organizationId: true,
        title: true,
        content: true,
        category: true,
        investigationStatus: true,
        severity: true,
        submittedAt: true,
        lastActivityAt: true,
        replyTokenHash: true,
        statusHistory: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            fromStatus: true,
            toStatus: true,
            changedByRole: true,
            publicNote: true,
            createdAt: true,
          },
        },
        messages: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            senderRole: true,
            body: true,
            createdAt: true,
          },
        },
      },
    });

    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    if (report.organizationId !== session.orgId) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    const timeline: TimelineEntry[] = report.statusHistory.map((entry) => ({
      id: entry.id,
      fromStatus: entry.fromStatus,
      toStatus: entry.toStatus,
      changedByRole: entry.changedByRole,
      publicNote: entry.publicNote,
      createdAt: entry.createdAt.toISOString(),
    }));

    const messages: MessageEntry[] = report.messages.map((msg) => ({
      id: msg.id,
      senderRole: msg.senderRole,
      body: msg.body,
      createdAt: msg.createdAt.toISOString(),
    }));

    const chatEnabled = report.replyTokenHash !== null;

    return NextResponse.json({
      report: {
        id: report.id,
        reportNumber: report.reportId.toString(),
        title: report.title,
        content: report.content,
        category: report.category,
        status: report.investigationStatus,
        severity: report.severity,
        submittedAt: report.submittedAt.toISOString(),
        lastActivityAt: report.lastActivityAt.toISOString(),
      },
      timeline,
      messages,
      chatEnabled,
    });
  } catch (error) {
    if (isNextjsDynamicBailout(error)) {
      throw error;
    }

    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in GET /api/company-admin/reports/[id]/messages", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json(
        { error: "Database connection error" },
        { status: 500 }
      );
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in GET /api/company-admin/reports/[id]/messages", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in GET /api/company-admin/reports/[id]/messages", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}


interface CreateMessageResponse {
  id: string;
  senderRole: string;
  body: string;
  createdAt: string;
}

const createMessageRequestSchema = z.object({
  body: chatMessageSchema,
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse<CreateMessageResponse | { error: string; details?: Record<string, string[]> }>> {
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

    const report = await prisma.reportIndex.findUnique({
      where: { id },
      select: {
        id: true,
        organizationId: true,
        replyTokenHash: true,
      },
    });

    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    if (report.organizationId !== session.orgId) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    if (report.replyTokenHash === null) {
      return NextResponse.json(
        { error: "Chat unavailable for legacy reports" },
        { status: 409 }
      );
    }

    const rawBody: unknown = await request.json();
    const validation = createMessageRequestSchema.safeParse(rawBody);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Invalid request", details: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { body } = validation.data;

    const result = await prisma.$transaction(async (tx) => {
      const message = await tx.reportMessage.create({
        data: {
          reportId: report.id,
          senderRole: "COMPANY_ADMIN",
          body,
        },
        select: {
          id: true,
          senderRole: true,
          body: true,
          createdAt: true,
        },
      });

      await tx.reportIndex.update({
        where: { id: report.id },
        data: { lastActivityAt: new Date() },
      });

      await writeAuditLog(tx, {
        actorWallet: session.wallet,
        actorRole: AuditActorRole.COMPANY_ADMIN,
        action: AuditAction.REPORT_MESSAGE_SENT,
        targetType: AuditTargetType.MESSAGE,
        targetId: message.id,
        orgId: session.orgId,
        metadata: {},
      });

      return message;
    });

    return NextResponse.json(
      {
        id: result.id,
        senderRole: result.senderRole,
        body: result.body,
        createdAt: result.createdAt.toISOString(),
      },
      { status: 201 }
    );
  } catch (error) {
    if (isNextjsDynamicBailout(error)) {
      throw error;
    }

    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in POST /api/company-admin/reports/[id]/messages", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json(
        { error: "Database connection error" },
        { status: 500 }
      );
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in POST /api/company-admin/reports/[id]/messages", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in POST /api/company-admin/reports/[id]/messages", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
