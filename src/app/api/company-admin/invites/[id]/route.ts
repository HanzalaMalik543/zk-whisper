import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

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

export async function DELETE(
  _request: NextRequest,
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

    await prisma.inviteCode.delete({
      where: { codeHash: id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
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
