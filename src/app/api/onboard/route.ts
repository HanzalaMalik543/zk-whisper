import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { createHash } from "crypto";
import { env } from "@/lib/env";

const onboardSchema = z.object({
  inviteCode: z.string().min(1, "Invite code is required"),
  identityCommitment: z
    .string()
    .min(1, "Identity commitment is required")
    .regex(/^(0x)?[0-9a-fA-F]+$/, "Invalid identity commitment format"),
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

function hashInviteCode(code: string): string {
  const pepper = env.INVITE_PEPPER ?? "";
  const hash = createHash("sha256");
  hash.update(code);
  hash.update(pepper);
  return hash.digest("hex");
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validation = onboardSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Invalid request", details: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { inviteCode, identityCommitment } = validation.data;

    const normalizedCommitment = identityCommitment.startsWith("0x")
      ? identityCommitment.slice(2).toLowerCase()
      : identityCommitment.toLowerCase();

    const codeHash = hashInviteCode(inviteCode);

    const result = await prisma.$transaction(async (tx) => {
      const invite = await tx.inviteCode.findUnique({
        where: { codeHash },
        include: { organization: true },
      });

      if (!invite) {
        return { error: "Invite code not found", status: 404 };
      }

      if (invite.isUsed) {
        return { error: "Invite code has already been used", status: 400 };
      }

      if (invite.expiresAt && invite.expiresAt < new Date()) {
        return { error: "Invite code has expired", status: 400 };
      }

      if (invite.organization.status !== "ACTIVE") {
        return { error: "Organization is not active", status: 403 };
      }

      const existingLeaf = await tx.merkleLeaf.findUnique({
        where: {
          organizationId_commitment: {
            organizationId: invite.organizationId,
            commitment: normalizedCommitment,
          },
        },
      });

      if (existingLeaf) {
        return { error: "Identity commitment already registered for this organization", status: 409 };
      }

      await tx.inviteCode.update({
        where: { codeHash },
        data: { isUsed: true },
      });

      const nextLeafIndex = invite.organization.syncedLeafCount;

      const merkleLeaf = await tx.merkleLeaf.create({
        data: {
          organizationId: invite.organizationId,
          commitment: normalizedCommitment,
          leafIndex: nextLeafIndex,
        },
      });

      await tx.organization.update({
        where: { id: invite.organizationId },
        data: { syncedLeafCount: { increment: 1 } },
      });

      return {
        success: true,
        data: {
          organizationName: invite.organization.name,
          domain: invite.organization.domain,
          orgId: invite.organization.orgId.toString(),
          leafIndex: merkleLeaf.leafIndex,
        },
      };
    });

    if ("error" in result) {
      logger.warn("Onboard request failed", {
        reason: result.error,
        status: result.status,
      });
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    logger.info("Employee onboarded successfully", {
      orgId: result.data.orgId,
      leafIndex: result.data.leafIndex,
    });

    return NextResponse.json(result.data, { status: 201 });
  } catch (error) {
    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in POST /api/onboard", {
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
        logger.warn("Unique constraint violation in POST /api/onboard", {
          code: error.code,
          meta: error.meta,
        });
        return NextResponse.json(
          { error: "Identity commitment already registered" },
          { status: 409 }
        );
      }

      logger.error("Prisma error in POST /api/onboard", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in POST /api/onboard", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
