import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, ReportCategory, ReportSeverity } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { generateReplyToken, hashReplyToken } from "@/lib/reply-token";

const REPORT_CATEGORIES = [
  "HARASSMENT",
  "DISCRIMINATION",
  "FRAUD",
  "SAFETY",
  "ETHICS",
  "RETALIATION",
  "OTHER",
] as const;

const REPORT_SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;

const reportSchema = z.object({
  identityCommitment: z
    .string()
    .min(1, "Identity commitment is required")
    .regex(/^[0-9a-fA-F]{64}$/, "Invalid identity commitment format"),
  nullifierHash: z
    .string()
    .min(1, "Nullifier hash is required")
    .regex(/^[0-9a-fA-F]{64}$/, "Invalid nullifier hash format"),
  category: z.enum(REPORT_CATEGORIES),
  title: z
    .string()
    .min(1, "Title is required")
    .max(150, "Title must be 150 characters or less"),
  content: z
    .string()
    .min(1, "Report content is required")
    .max(5000, "Report content must be 5000 characters or less"),
  severity: z.enum(REPORT_SEVERITIES).optional().default("MEDIUM"),
});

interface ReportSubmissionResponse {
  reportId: string;
  reportNumber: string;
  status: string;
  severity: string;
  submittedAt: string;
  replyToken: string;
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

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validation = reportSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Invalid request", details: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { identityCommitment, nullifierHash, category, title, content, severity } = validation.data;

    const normalizedCommitment = identityCommitment.toLowerCase();
    const normalizedNullifier = nullifierHash.toLowerCase();

    const replyToken = generateReplyToken();
    const replyTokenHash = hashReplyToken(replyToken);

    const result = await prisma.$transaction(async (tx) => {
      const merkleLeaf = await tx.merkleLeaf.findFirst({
        where: { commitment: normalizedCommitment },
        include: { organization: true },
      });

      if (!merkleLeaf) {
        return { error: "Identity not found", status: 404 };
      }

      if (merkleLeaf.organization.status !== "ACTIVE") {
        return { error: "Organization is not active", status: 403 };
      }

      const existingReport = await tx.reportIndex.findUnique({
        where: {
          organizationId_nullifierHash: {
            organizationId: merkleLeaf.organizationId,
            nullifierHash: normalizedNullifier,
          },
        },
      });

      if (existingReport) {
        return { error: "Report with this nullifier already submitted", status: 409 };
      }

      const report = await tx.reportIndex.create({
        data: {
          organizationId: merkleLeaf.organizationId,
          nullifierHash: normalizedNullifier,
          epochId: merkleLeaf.organization.activeEpochId,
          category: category as ReportCategory,
          title,
          content,
          severity: severity as ReportSeverity,
          replyTokenHash,
        },
      });

      await tx.reportStatusHistory.create({
        data: {
          reportId: report.id,
          fromStatus: null,
          toStatus: "PENDING",
          changedByRole: "SYSTEM",
          publicNote: null,
        },
      });

      const response: ReportSubmissionResponse = {
        reportId: report.id,
        reportNumber: report.reportId.toString(),
        status: report.investigationStatus,
        severity: report.severity,
        submittedAt: report.submittedAt.toISOString(),
        replyToken,
      };

      return {
        success: true,
        data: response,
      };
    });

    if ("error" in result) {
      logger.warn("Report submission failed", {
        reason: result.error,
        status: result.status,
      });
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    logger.info("Anonymous report submitted", {
      reportId: result.data.reportId,
    });

    return NextResponse.json(result.data, { status: 201 });
  } catch (error) {
    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in POST /api/reports", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json(
        { error: "Database connection error" },
        { status: 500 }
      );
    }

    if (isPrismaError(error)) {
      if (error.code === "P2002") {
        logger.warn("Unique constraint violation in POST /api/reports", {
          code: error.code,
          meta: error.meta,
        });
        return NextResponse.json(
          { error: "Report with this nullifier already submitted" },
          { status: 409 }
        );
      }

      logger.error("Prisma error in POST /api/reports", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in POST /api/reports", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
