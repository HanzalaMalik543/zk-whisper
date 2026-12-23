import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { verifyReplyToken } from "@/lib/reply-token";

const HEADER_TOKEN_KEY = "x-report-token";

const uuidSchema = z.string().uuid("Invalid report ID format");

const bodySchema = z.object({
  replyToken: z.string().min(1, "Reply token is required"),
});

interface MessageResponse {
  id: string;
  senderRole: string;
  body: string;
  createdAt: string;
}

interface ReadMessagesResponse {
  status: string;
  severity: string;
  lastActivityAt: string;
  messages: MessageResponse[];
}

interface ErrorResponse {
  error: string;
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

async function extractToken(request: NextRequest): Promise<string | null> {
  const headerToken = request.headers.get(HEADER_TOKEN_KEY);
  if (headerToken) {
    return headerToken;
  }

  const contentType = request.headers.get("content-type");
  if (contentType?.includes("application/json")) {
    try {
      const body: unknown = await request.json();
      const parsed = bodySchema.safeParse(body);
      if (parsed.success) {
        return parsed.data.replyToken;
      }
    } catch {
      return null;
    }
  }

  return null;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse<ReadMessagesResponse | ErrorResponse>> {
  try {
    const { id } = await params;
    const idValidation = uuidSchema.safeParse(id);

    if (!idValidation.success) {
      return NextResponse.json(
        { error: "Invalid report ID format" },
        { status: 400 }
      );
    }

    const token = await extractToken(request);

    if (!token) {
      return NextResponse.json(
        { error: "Reply token is required" },
        { status: 400 }
      );
    }

    const report = await prisma.reportIndex.findUnique({
      where: { id: idValidation.data },
      select: {
        id: true,
        replyTokenHash: true,
        investigationStatus: true,
        severity: true,
        lastActivityAt: true,
        messages: {
          select: {
            id: true,
            senderRole: true,
            body: true,
            createdAt: true,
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

    if (report.replyTokenHash === null) {
      return NextResponse.json(
        { error: "This report does not support messaging" },
        { status: 409 }
      );
    }

    const isValidToken = verifyReplyToken(token, report.replyTokenHash);

    if (!isValidToken) {
      logger.warn("Invalid reply token attempt", { reportId: report.id });
      return NextResponse.json(
        { error: "Access denied" },
        { status: 403 }
      );
    }

    logger.info("Messages retrieved via reply token", { reportId: report.id });

    const messagesResponse: MessageResponse[] = report.messages.map((msg) => ({
      id: msg.id,
      senderRole: msg.senderRole,
      body: msg.body,
      createdAt: msg.createdAt.toISOString(),
    }));

    return NextResponse.json({
      status: report.investigationStatus,
      severity: report.severity,
      lastActivityAt: report.lastActivityAt.toISOString(),
      messages: messagesResponse,
    });
  } catch (error) {
    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in POST /api/reports/[id]/messages/read", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json(
        { error: "Database connection error" },
        { status: 500 }
      );
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in POST /api/reports/[id]/messages/read", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in POST /api/reports/[id]/messages/read", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
