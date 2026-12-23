import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import {
  writeAuditLog,
  AuditAction,
  AuditActorRole,
  AuditTargetType,
} from "@/lib/audit";

const updateStatusSchema = z.object({
  status: z.enum(["PENDING", "ACTIVE", "SUSPENDED"]),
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
) {
  try {
    const session = await getSessionFromCookies();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;

    const body = await request.json();
    const validation = updateStatusSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Invalid request", details: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { status } = validation.data;

    const existing = await prisma.organization.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    const organization = await prisma.$transaction(async (tx) => {
      const updated = await tx.organization.update({
        where: { id },
        data: { status },
        select: {
          id: true,
          orgId: true,
          name: true,
          domain: true,
          adminWallet: true,
          status: true,
          createdAt: true,
        },
      });

      await writeAuditLog(tx, {
        actorWallet: session.wallet,
        actorRole: AuditActorRole.SUPER_ADMIN,
        action: AuditAction.ORG_STATUS_UPDATED,
        targetType: AuditTargetType.ORGANIZATION,
        targetId: updated.id,
        orgId: updated.id,
        metadata: {
          fromStatus: existing.status,
          toStatus: status,
        },
      });

      return updated;
    });

    return NextResponse.json({
      organization: {
        ...organization,
        orgId: organization.orgId.toString(),
      },
    });
  } catch (error) {
    if (isNextjsDynamicBailout(error)) {
      throw error;
    }

    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in PATCH /api/super-admin/orgs/[id]", {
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
        return NextResponse.json({ error: "Organization not found" }, { status: 404 });
      }

      if (error.code === "P2002") {
        logger.warn("Unique constraint violation in PATCH /api/super-admin/orgs/[id]", {
          code: error.code,
          meta: error.meta,
        });
        return NextResponse.json(
          { error: "Conflict: data already exists" },
          { status: 409 }
        );
      }

      logger.error("Prisma error in PATCH /api/super-admin/orgs/[id]", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in PATCH /api/super-admin/orgs/[id]", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
