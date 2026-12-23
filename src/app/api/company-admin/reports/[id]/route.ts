import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, InvestigationStatus, ReportSeverity } from "@prisma/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import {
  validateStatusTransition,
  severitySchema,
  publicNoteSchema,
} from "@/lib/validators/v11";
import {
  writeAuditLog,
  AuditAction,
  AuditActorRole,
  AuditTargetType,
} from "@/lib/audit";

const updateReportSchema = z.object({
  status: z.nativeEnum(InvestigationStatus).optional(),
  severity: severitySchema.optional(),
  publicNote: publicNoteSchema,
});

interface UpdateReportInput {
  status?: InvestigationStatus;
  severity?: ReportSeverity;
  publicNote?: string;
}

interface ReportResponse {
  id: string;
  reportNumber: string;
  category: string;
  title: string;
  content: string;
  status: InvestigationStatus;
  severity: ReportSeverity;
  submittedAt: string;
  lastActivityAt: string;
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

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const session = await getSessionFromCookies();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.role !== "COMPANY_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!session.orgId) {
      return NextResponse.json(
        { error: "No organization associated" },
        { status: 403 }
      );
    }

    const { id } = await params;

    const body: unknown = await request.json();
    const validation = updateReportSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Invalid request",
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { status, severity, publicNote }: UpdateReportInput = validation.data;

    if (status === undefined && severity === undefined) {
      return NextResponse.json(
        { error: "At least one of status or severity must be provided" },
        { status: 400 }
      );
    }

    const existingReport = await prisma.reportIndex.findUnique({
      where: { id },
      select: {
        id: true,
        organizationId: true,
        investigationStatus: true,
        severity: true,
      },
    });

    if (!existingReport || existingReport.organizationId !== session.orgId) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    if (status !== undefined) {
      const transitionResult = validateStatusTransition(
        existingReport.investigationStatus,
        status
      );

      if (!transitionResult.valid) {
        return NextResponse.json(
          { error: transitionResult.reason },
          { status: 400 }
        );
      }
    }

    const updatedReport = await prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const updateData: Prisma.ReportIndexUpdateInput = {
          lastActivityAt: new Date(),
        };

        if (status !== undefined) {
          updateData.investigationStatus = status;
        }

        if (severity !== undefined) {
          updateData.severity = severity;
        }

        const report = await tx.reportIndex.update({
          where: { id },
          data: updateData,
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
          },
        });

        if (status !== undefined) {
          await tx.reportStatusHistory.create({
            data: {
              reportId: id,
              fromStatus: existingReport.investigationStatus,
              toStatus: status,
              changedByRole: "COMPANY_ADMIN",
              publicNote: publicNote ?? null,
            },
          });

          await writeAuditLog(tx, {
            actorWallet: session.wallet,
            actorRole: AuditActorRole.COMPANY_ADMIN,
            action: AuditAction.REPORT_STATUS_UPDATED,
            targetType: AuditTargetType.REPORT,
            targetId: id,
            orgId: session.orgId,
            metadata: {
              fromStatus: existingReport.investigationStatus,
              toStatus: status,
            },
          });
        }

        if (severity !== undefined && severity !== existingReport.severity) {
          await writeAuditLog(tx, {
            actorWallet: session.wallet,
            actorRole: AuditActorRole.COMPANY_ADMIN,
            action: AuditAction.REPORT_SEVERITY_UPDATED,
            targetType: AuditTargetType.REPORT,
            targetId: id,
            orgId: session.orgId,
            metadata: {
              fromSeverity: existingReport.severity,
              toSeverity: severity,
            },
          });
        }

        return report;
      }
    );

    const response: ReportResponse = {
      id: updatedReport.id,
      reportNumber: updatedReport.reportId.toString(),
      category: updatedReport.category,
      title: updatedReport.title,
      content: updatedReport.content,
      status: updatedReport.investigationStatus,
      severity: updatedReport.severity,
      submittedAt: updatedReport.submittedAt.toISOString(),
      lastActivityAt: updatedReport.lastActivityAt.toISOString(),
    };

    return NextResponse.json({ report: response });
  } catch (error) {
    if (isNextjsDynamicBailout(error)) {
      throw error;
    }

    if (isPrismaConnectionError(error)) {
      logger.error(
        "Database connection error in PATCH /api/company-admin/reports/[id]",
        {
          errorMessage: error.message,
          errorCode: error.errorCode,
        }
      );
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

    logger.error(
      "Unexpected error in PATCH /api/company-admin/reports/[id]",
      {
        error: error instanceof Error ? error.message : String(error),
      }
    );
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
