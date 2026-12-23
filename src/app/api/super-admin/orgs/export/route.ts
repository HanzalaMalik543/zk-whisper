import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, OrgStatus } from "@prisma/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { buildCsv, csvHeaders } from "@/lib/csv";
import {
  writeAuditLog,
  AuditAction,
  AuditActorRole,
  AuditTargetType,
} from "@/lib/audit";

const querySchema = z.object({
  search: z.string().optional(),
  status: z.nativeEnum(OrgStatus).optional(),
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

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const session = await getSessionFromCookies();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const searchParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const validation = querySchema.safeParse(searchParams);

    if (!validation.success) {
      return NextResponse.json({ error: "Invalid query parameters" }, { status: 400 });
    }

    const { search, status } = validation.data;

    const where: Prisma.OrganizationWhereInput = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { domain: { contains: search, mode: "insensitive" } },
      ];
    }

    if (status) {
      where.status = status;
    }

    const organizations = await prisma.organization.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: {
        orgId: true,
        name: true,
        domain: true,
        adminWallet: true,
        status: true,
        createdAt: true,
        _count: {
          select: { reports: true },
        },
      },
    });

    const headers = [
      "Org ID",
      "Name",
      "Domain",
      "Admin Wallet",
      "Status",
      "Created At",
      "Report Count",
    ];

    const rows = organizations.map((org) => [
      org.orgId.toString(),
      org.name,
      org.domain,
      org.adminWallet,
      org.status,
      org.createdAt.toISOString(),
      org._count.reports,
    ]);

    await prisma.$transaction(async (tx) => {
      await writeAuditLog(tx, {
        actorWallet: session.wallet,
        actorRole: AuditActorRole.SUPER_ADMIN,
        action: AuditAction.ORG_EXPORTED,
        targetType: AuditTargetType.EXPORT,
        targetId: "platform",
        orgId: null,
        metadata: {
          rowCount: organizations.length,
        },
      });
    });

    const csvContent = buildCsv(headers, rows);
    const filename = `orgs-export-${new Date().toISOString().split("T")[0]}.csv`;

    return new NextResponse(csvContent, {
      status: 200,
      headers: csvHeaders(filename) as HeadersInit,
    });
  } catch (error) {
    if (isNextjsDynamicBailout(error)) {
      throw error;
    }

    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in GET /api/super-admin/orgs/export", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json({ error: "Database connection error" }, { status: 500 });
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in GET /api/super-admin/orgs/export", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in GET /api/super-admin/orgs/export", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
