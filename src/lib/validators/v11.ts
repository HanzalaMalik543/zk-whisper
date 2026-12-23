import { z } from "zod";
import {
  InvestigationStatus,
  ReportSeverity,
  AuditAction,
  AuditActorRole,
} from "@prisma/client";

export const severitySchema = z.enum([
  ReportSeverity.LOW,
  ReportSeverity.MEDIUM,
  ReportSeverity.HIGH,
  ReportSeverity.CRITICAL,
]);

export const publicNoteSchema = z.string().max(500).trim().optional();

export const chatMessageSchema = z.string().min(1).max(2000).trim();

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const auditLogFilterSchema = z.object({
  action: z.nativeEnum(AuditAction).optional(),
  actorWallet: z.string().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  orgId: z.string().uuid().optional(),
  actorRole: z.nativeEnum(AuditActorRole).optional(),
});

interface StatusTransitionResult {
  valid: boolean;
  reason?: string;
}

const allowedTransitions: Record<InvestigationStatus, InvestigationStatus[]> = {
  [InvestigationStatus.PENDING]: [
    InvestigationStatus.UNDER_REVIEW,
    InvestigationStatus.INVESTIGATING,
    InvestigationStatus.RESOLVED,
    InvestigationStatus.DISMISSED,
  ],
  [InvestigationStatus.UNDER_REVIEW]: [
    InvestigationStatus.INVESTIGATING,
    InvestigationStatus.RESOLVED,
    InvestigationStatus.DISMISSED,
  ],
  [InvestigationStatus.INVESTIGATING]: [
    InvestigationStatus.RESOLVED,
    InvestigationStatus.DISMISSED,
  ],
  [InvestigationStatus.RESOLVED]: [InvestigationStatus.INVESTIGATING],
  [InvestigationStatus.DISMISSED]: [InvestigationStatus.INVESTIGATING],
};

export function validateStatusTransition(
  from: InvestigationStatus,
  to: InvestigationStatus
): StatusTransitionResult {
  if (from === to) {
    return {
      valid: false,
      reason: `Status is already ${from}`,
    };
  }

  const allowed = allowedTransitions[from];
  if (allowed.includes(to)) {
    return { valid: true };
  }

  return {
    valid: false,
    reason: `Transition from ${from} to ${to} is not allowed`,
  };
}
