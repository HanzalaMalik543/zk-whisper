import { NextRequest, NextResponse } from "next/server";
import { Prisma, AuditAction, AuditActorRole, AuditTargetType } from "@prisma/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { paginationSchema, auditLogFilterSchema } from "@/lib/validators/v11";

interface AuditLogEntry {
  id: string;
  orgId: string | null;
  actorWallet: string;
  actorRole: AuditActorRole;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId: string;
  metadata: Prisma.JsonValue;
  createdAt: string;
}

interface AuditLogsResponse {
  items: AuditLogEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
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

export async function GET(request: NextRequest) {
  try {
    const session = await getSessionFromCookies();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const searchParams = request.nextUrl.searchParams;

    const paginationResult = paginationSchema.safeParse({
      page: searchParams.get("page") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    if (!paginationResult.success) {
      return NextResponse.json(
        { error: "Invalid pagination parameters", details: paginationResult.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { page, limit } = paginationResult.data;

    const filterResult = auditLogFilterSchema.safeParse({
      action: searchParams.get("action") ?? undefined,
      actorWallet: searchParams.get("actorWallet") ?? undefined,
      from: searchParams.get("from") ?? undefined,
      to: searchParams.get("to") ?? undefined,
      orgId: searchParams.get("orgId") ?? undefined,
      actorRole: searchParams.get("actorRole") ?? undefined,
    });

    if (!filterResult.success) {
      return NextResponse.json(
        { error: "Invalid filter parameters", details: filterResult.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const filters = filterResult.data;

    const whereClause: Prisma.AuditLogWhereInput = {};

    if (filters.orgId) {
      whereClause.orgId = filters.orgId;
    }

    if (filters.actorRole) {
      whereClause.actorRole = filters.actorRole;
    }

    if (filters.action) {
      whereClause.action = filters.action;
    }

    if (filters.actorWallet) {
      whereClause.actorWallet = filters.actorWallet.toLowerCase();
    }

    if (filters.from || filters.to) {
      whereClause.createdAt = {};
      if (filters.from) {
        whereClause.createdAt.gte = new Date(filters.from);
      }
      if (filters.to) {
        whereClause.createdAt.lte = new Date(filters.to);
      }
    }

    const [auditLogs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where: whereClause,
        orderBy: [
          { createdAt: "desc" },
          { id: "desc" },
        ],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          orgId: true,
          actorWallet: true,
          actorRole: true,
          action: true,
          targetType: true,
          targetId: true,
          metadata: true,
          createdAt: true,
        },
      }),
      prisma.auditLog.count({ where: whereClause }),
    ]);

    const items: AuditLogEntry[] = auditLogs.map((log) => ({
      id: log.id,
      orgId: log.orgId,
      actorWallet: log.actorWallet,
      actorRole: log.actorRole,
      action: log.action,
      targetType: log.targetType,
      targetId: log.targetId,
      metadata: log.metadata,
      createdAt: log.createdAt.toISOString(),
    }));

    const totalPages = Math.ceil(total / limit);

    const response: AuditLogsResponse = {
      items,
      total,
      page,
      limit,
      totalPages,
    };

    return NextResponse.json(response);
  } catch (error) {
    if (isNextjsDynamicBailout(error)) {
      throw error;
    }

    if (isPrismaConnectionError(error)) {
      logger.error("Database connection error in GET /api/super-admin/audit-logs", {
        errorMessage: error.message,
        errorCode: error.errorCode,
      });
      return NextResponse.json(
        { error: "Database connection error" },
        { status: 500 }
      );
    }

    if (isPrismaError(error)) {
      logger.error("Prisma error in GET /api/super-admin/audit-logs", {
        code: error.code,
        message: error.message,
        meta: error.meta,
      });
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    logger.error("Unexpected error in GET /api/super-admin/audit-logs", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
