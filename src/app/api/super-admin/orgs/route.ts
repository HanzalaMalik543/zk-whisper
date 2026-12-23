import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { isAddress } from "viem";
import { randomBytes, createHash } from "crypto";
import { env } from "@/lib/env";
import {
  writeAuditLog,
  AuditAction,
  AuditActorRole,
  AuditTargetType,
} from "@/lib/audit";

const createOrgSchema = z.object({
  name: z.string().min(1).max(255),
  domain: z.string().min(1).max(255),
  adminWallet: z.string().refine((val) => isAddress(val), {
    message: "Invalid Ethereum address",
  }),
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

function generateEncryptionKeyPair(): { publicKey: string; wrappedPrivateKey: string } {
  const privateKey = randomBytes(32);
  const publicKey = randomBytes(32);

  const pepper = env.INVITE_PEPPER ?? "";
  const hash = createHash("sha256");
  hash.update(privateKey);
  hash.update(pepper);
  const wrappedPrivateKey = hash.digest("hex");

  return {
    publicKey: publicKey.toString("hex"),
    wrappedPrivateKey,
  };
}

export async function GET() {
  try {
    const session = await getSessionFromCookies();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const organizations = await prisma.organization.findMany({
      orderBy: { createdAt: "desc" },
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

    const serializedOrgs = organizations.map((org) => ({
      ...org,
      orgId: org.orgId.toString(),
    }));

    return NextResponse.json({ organizations: serializedOrgs });
  } catch (error) {
    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in GET /api/super-admin/orgs", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json(
        { error: "Database connection error" },
        { status: 500 }
      );
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in GET /api/super-admin/orgs", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in GET /api/super-admin/orgs", {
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

    if (session.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const validation = createOrgSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Invalid request", details: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { name, domain, adminWallet } = validation.data;
    const normalizedWallet = adminWallet.toLowerCase();

    const existingByWallet = await prisma.organization.findUnique({
      where: { adminWallet: normalizedWallet },
    });

    if (existingByWallet) {
      return NextResponse.json(
        { error: "An organization with this admin wallet already exists" },
        { status: 409 }
      );
    }

    const existingByDomain = await prisma.organization.findFirst({
      where: { domain: domain.toLowerCase() },
    });

    if (existingByDomain) {
      return NextResponse.json(
        { error: "An organization with this domain already exists" },
        { status: 409 }
      );
    }

    const { publicKey, wrappedPrivateKey } = generateEncryptionKeyPair();

    const organization = await prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name,
          domain: domain.toLowerCase(),
          adminWallet: normalizedWallet,
          encryptionPubKey: publicKey,
          wrappedPrivKey: wrappedPrivateKey,
          status: "PENDING",
        },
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
        action: AuditAction.ORG_REGISTERED,
        targetType: AuditTargetType.ORGANIZATION,
        targetId: org.id,
        orgId: null,
        metadata: {
          name,
          domain: domain.toLowerCase(),
          adminWallet: normalizedWallet,
        },
      });

      return org;
    });

    return NextResponse.json(
      {
        organization: {
          ...organization,
          orgId: organization.orgId.toString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in POST /api/super-admin/orgs", {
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
        const target = error.meta?.target;
        logger.warn("Unique constraint violation in POST /api/super-admin/orgs", {
          code: error.code,
          target,
        });
        return NextResponse.json(
          { error: "An organization with this data already exists" },
          { status: 409 }
        );
      }

      logger.error("Prisma error in POST /api/super-admin/orgs", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in POST /api/super-admin/orgs", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
