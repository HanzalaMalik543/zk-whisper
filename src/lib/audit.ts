import type { Prisma } from "@prisma/client";
import {
  AuditAction,
  AuditActorRole,
  AuditTargetType,
} from "@prisma/client";

export interface WriteAuditLogInput {
  actorWallet: string;
  actorRole: AuditActorRole;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId: string;
  orgId: string | null;
  metadata?: Prisma.InputJsonValue;
}

export async function writeAuditLog(
  tx: Prisma.TransactionClient,
  input: WriteAuditLogInput
): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorWallet: input.actorWallet.toLowerCase(),
      actorRole: input.actorRole,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      orgId: input.orgId,
      metadata: input.metadata ?? undefined,
    },
  });
}

export { AuditAction, AuditActorRole, AuditTargetType };
