import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, InvestigationStatus, MessageSenderRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { verifyReplyToken } from "@/lib/reply-token";
import { chatMessageSchema } from "@/lib/validators/v11";

const uuidSchema = z.string().uuid("Invalid report ID format");

const sendMessageRequestSchema = z.object({
  body: chatMessageSchema,
  replyToken: z.string().optional(),
});

interface SendMessageResponse {
  id: string;
  senderRole: MessageSenderRole;
  body: string;
  createdAt: string;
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

function extractReplyToken(
  request: NextRequest,
  bodyToken: string | undefined
): string | null {
  const headerToken = request.headers.get("X-Report-Token");
  if (headerToken) {
    return headerToken;
  }
  if (bodyToken) {
    return bodyToken;
  }
  return null;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse<SendMessageResponse | ErrorResponse>> {
  try {
    const { id } = await params;
    const idValidation = uuidSchema.safeParse(id);

    if (!idValidation.success) {
      return NextResponse.json(
        { error: "Invalid report ID format" },
        { status: 400 }
      );
    }

    const rawBody = await request.json();
    const bodyValidation = sendMessageRequestSchema.safeParse(rawBody);

    if (!bodyValidation.success) {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 }
      );
    }

    const { body: messageBody, replyToken: bodyToken } = bodyValidation.data;
    const replyToken = extractReplyToken(request, bodyToken);

    if (!replyToken) {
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
        { error: "Chat unavailable for legacy reports" },
        { status: 409 }
      );
    }

    const isTokenValid = verifyReplyToken(replyToken, report.replyTokenHash);

    if (!isTokenValid) {
      return NextResponse.json(
        { error: "Invalid reply token" },
        { status: 403 }
      );
    }

    if (
      report.investigationStatus === InvestigationStatus.RESOLVED ||
      report.investigationStatus === InvestigationStatus.DISMISSED
    ) {
      return NextResponse.json(
        { error: "Replies are disabled for this report" },
        { status: 403 }
      );
    }

    const now = new Date();

    const createdMessage = await prisma.$transaction(async (tx) => {
      const message = await tx.reportMessage.create({
        data: {
          reportId: report.id,
          senderRole: MessageSenderRole.REPORTER,
          body: messageBody,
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
        data: { lastActivityAt: now },
      });

      return message;
    });

    logger.info("Anonymous reporter message created", { reportId: report.id });

    return NextResponse.json(
      {
        id: createdMessage.id,
        senderRole: createdMessage.senderRole,
        body: createdMessage.body,
        createdAt: createdMessage.createdAt.toISOString(),
      },
      { status: 201 }
    );
  } catch (error) {
    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in POST /api/reports/[id]/messages", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json(
        { error: "Database connection error" },
        { status: 500 }
      );
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in POST /api/reports/[id]/messages", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in POST /api/reports/[id]/messages", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
