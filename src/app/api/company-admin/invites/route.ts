import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { randomBytes, createHash } from "crypto";
import { env } from "@/lib/env";
import {
  writeAuditLog,
  AuditAction,
  AuditActorRole,
  AuditTargetType,
} from "@/lib/audit";

const createInvitesSchema = z.object({
  count: z.number().int().min(1).max(20).default(1),
  expiresInDays: z.number().int().min(1).max(365).optional(),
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

function generateInviteCode(): string {
  return randomBytes(16).toString("hex");
}

function hashInviteCode(code: string): string {
  const pepper = env.INVITE_PEPPER ?? "";
  const hash = createHash("sha256");
  hash.update(code);
  hash.update(pepper);
  return hash.digest("hex");
}

export async function GET() {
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

    const inviteCodes = await prisma.inviteCode.findMany({
      where: { organizationId: session.orgId },
      orderBy: { createdAt: "desc" },
      select: {
        codeHash: true,
        isUsed: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    const invites = inviteCodes.map((invite) => ({
      id: invite.codeHash,
      isUsed: invite.isUsed,
      expiresAt: invite.expiresAt?.toISOString() ?? null,
      createdAt: invite.createdAt.toISOString(),
      status: invite.isUsed
        ? "USED"
        : invite.expiresAt && invite.expiresAt < new Date()
          ? "EXPIRED"
          : "ACTIVE",
    }));

    return NextResponse.json({ invites });
  } catch (error) {
    if (isNextjsDynamicBailout(error)) {
      throw error;
    }

    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in GET /api/company-admin/invites", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json(
        { error: "Database connection error" },
        { status: 500 }
      );
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in GET /api/company-admin/invites", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in GET /api/company-admin/invites", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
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

    const body = await request.json();
    const validation = createInvitesSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Invalid request", details: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { count, expiresInDays } = validation.data;

    const expiresAt = expiresInDays
      ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000)
      : null;

    const plaintextCodes: string[] = [];
    const inviteData: { codeHash: string; organizationId: string; expiresAt: Date | null }[] = [];

    for (let i = 0; i < count; i++) {
      const plaintext = generateInviteCode();
      const hashed = hashInviteCode(plaintext);
      plaintextCodes.push(plaintext);
      inviteData.push({
        codeHash: hashed,
        organizationId: session.orgId,
        expiresAt,
      });
    }

    const auditMetadata: { expiresAt: string } | Record<string, never> = expiresAt
      ? { expiresAt: expiresAt.toISOString() }
      : {};

    await prisma.$transaction(async (tx) => {
      for (const invite of inviteData) {
        await tx.inviteCode.create({
          data: invite,
        });

        await writeAuditLog(tx, {
          actorWallet: session.wallet,
          actorRole: AuditActorRole.COMPANY_ADMIN,
          action: AuditAction.INVITE_CREATED,
          targetType: AuditTargetType.INVITE,
          targetId: invite.codeHash,
          orgId: session.orgId,
          metadata: auditMetadata,
        });
      }
    });

    const createdInvites = plaintextCodes.map((code, index) => ({
      code,
      id: inviteData[index].codeHash,
      expiresAt: expiresAt?.toISOString() ?? null,
      createdAt: new Date().toISOString(),
      status: "ACTIVE" as const,
    }));

    return NextResponse.json({ invites: createdInvites }, { status: 201 });
  } catch (error) {
    if (isNextjsDynamicBailout(error)) {
      throw error;
    }

    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in POST /api/company-admin/invites", {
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
        logger.warn("Unique constraint violation in POST /api/company-admin/invites", {
          code: error.code,
          meta: error.meta,
        });
        return NextResponse.json(
          { error: "Invite code collision, please try again" },
          { status: 409 }
        );
      }

      logger.error("Prisma error in POST /api/company-admin/invites", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in POST /api/company-admin/invites", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
