import { NextRequest, NextResponse } from "next/server";
import { Prisma, AuditAction, AuditActorRole, AuditTargetType } from "@prisma/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { writeAuditLog } from "@/lib/audit";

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

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse<{ success: boolean } | { error: string }>> {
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

    const invite = await prisma.inviteCode.findUnique({
      where: { codeHash: id },
    });

    if (!invite) {
      return NextResponse.json({ error: "Invite code not found" }, { status: 404 });
    }

    if (invite.organizationId !== session.orgId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (invite.isUsed) {
      return NextResponse.json(
        { error: "Cannot revoke a used invite code" },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.inviteCode.delete({
        where: { codeHash: id },
      });

      await writeAuditLog(tx, {
        actorWallet: session.wallet,
        actorRole: AuditActorRole.COMPANY_ADMIN,
        action: AuditAction.INVITE_REVOKED,
        targetType: AuditTargetType.INVITE,
        targetId: id,
        orgId: session.orgId,
        metadata: {},
      });
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (isNextjsDynamicBailout(error)) {
      throw error;
    }

    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in DELETE /api/company-admin/invites/[id]", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json(
        { error: "Database connection error" },
        { status: 500 }
      );
    }

    if (isPrismaError(error)) {
      if (error.code === "P2025") {
        return NextResponse.json({ error: "Invite code not found" }, { status: 404 });
      }

      logger.error("Prisma error in DELETE /api/company-admin/invites/[id]", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in DELETE /api/company-admin/invites/[id]", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
