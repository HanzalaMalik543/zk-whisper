-- CreateEnum
CREATE TYPE "ReportSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "MessageSenderRole" AS ENUM ('REPORTER', 'COMPANY_ADMIN');

-- CreateEnum
CREATE TYPE "AuditActorRole" AS ENUM ('SUPER_ADMIN', 'COMPANY_ADMIN');

-- CreateEnum
CREATE TYPE "AuditTargetType" AS ENUM ('ORGANIZATION', 'INVITE', 'REPORT', 'MESSAGE', 'EXPORT');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('ORG_REGISTERED', 'ORG_STATUS_UPDATED', 'INVITE_CREATED', 'INVITE_REVOKED', 'REPORT_STATUS_UPDATED', 'REPORT_SEVERITY_UPDATED', 'REPORT_MESSAGE_SENT', 'REPORT_EXPORTED', 'ORG_EXPORTED');

-- AlterEnum
ALTER TYPE "InvestigationStatus" ADD VALUE 'UNDER_REVIEW';

-- AlterTable
ALTER TABLE "report_indices" ADD COLUMN     "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "replyTokenHash" TEXT,
ADD COLUMN     "severity" "ReportSeverity" NOT NULL DEFAULT 'MEDIUM';

-- CreateTable
CREATE TABLE "report_status_history" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT NOT NULL,
    "changedByRole" TEXT NOT NULL,
    "publicNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_messages" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "senderRole" "MessageSenderRole" NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "orgId" TEXT,
    "actorWallet" TEXT NOT NULL,
    "actorRole" "AuditActorRole" NOT NULL,
    "action" "AuditAction" NOT NULL,
    "targetType" "AuditTargetType" NOT NULL,
    "targetId" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "report_status_history_reportId_createdAt_idx" ON "report_status_history"("reportId", "createdAt");

-- CreateIndex
CREATE INDEX "report_messages_reportId_createdAt_idx" ON "report_messages"("reportId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_orgId_createdAt_idx" ON "audit_logs"("orgId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_actorRole_action_createdAt_idx" ON "audit_logs"("actorRole", "action", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_targetType_targetId_idx" ON "audit_logs"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "report_indices_organizationId_investigationStatus_severity__idx" ON "report_indices"("organizationId", "investigationStatus", "severity", "submittedAt");

-- CreateIndex
CREATE INDEX "report_indices_organizationId_lastActivityAt_idx" ON "report_indices"("organizationId", "lastActivityAt");

-- AddForeignKey
ALTER TABLE "report_status_history" ADD CONSTRAINT "report_status_history_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "report_indices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_messages" ADD CONSTRAINT "report_messages_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "report_indices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
