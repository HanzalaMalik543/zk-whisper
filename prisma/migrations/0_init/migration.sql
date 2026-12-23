-- CreateEnum
CREATE TYPE "OrgStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "InvestigationStatus" AS ENUM ('PENDING', 'INVESTIGATING', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "ReportCategory" AS ENUM ('HARASSMENT', 'DISCRIMINATION', 'FRAUD', 'SAFETY', 'ETHICS', 'RETALIATION', 'OTHER');

-- CreateTable
CREATE TABLE "organizations" (
    "id" TEXT NOT NULL,
    "orgId" BIGSERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "adminWallet" TEXT NOT NULL,
    "encryptionPubKey" TEXT NOT NULL,
    "wrappedPrivKey" TEXT NOT NULL,
    "status" "OrgStatus" NOT NULL DEFAULT 'PENDING',
    "activeEpochId" BIGINT NOT NULL DEFAULT 1,
    "syncedLeafCount" INTEGER NOT NULL DEFAULT 0,
    "currentMerkleRoot" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invite_codes" (
    "codeHash" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "isUsed" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invite_codes_pkey" PRIMARY KEY ("codeHash")
);

-- CreateTable
CREATE TABLE "merkle_leaves" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "commitment" TEXT NOT NULL,
    "leafIndex" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "merkle_leaves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_indices" (
    "id" TEXT NOT NULL,
    "reportId" BIGSERIAL NOT NULL,
    "organizationId" TEXT NOT NULL,
    "nullifierHash" TEXT NOT NULL,
    "epochId" BIGINT NOT NULL DEFAULT 1,
    "category" "ReportCategory" NOT NULL DEFAULT 'OTHER',
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "reportCID" TEXT,
    "txHash" TEXT,
    "investigationStatus" "InvestigationStatus" NOT NULL DEFAULT 'PENDING',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_indices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "siwe_nonces" (
    "nonce" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "siwe_nonces_pkey" PRIMARY KEY ("nonce")
);

-- CreateTable
CREATE TABLE "rate_limits" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "windowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_orgId_key" ON "organizations"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_adminWallet_key" ON "organizations"("adminWallet");

-- CreateIndex
CREATE INDEX "invite_codes_organizationId_idx" ON "invite_codes"("organizationId");

-- CreateIndex
CREATE INDEX "merkle_leaves_organizationId_idx" ON "merkle_leaves"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "merkle_leaves_organizationId_commitment_key" ON "merkle_leaves"("organizationId", "commitment");

-- CreateIndex
CREATE UNIQUE INDEX "merkle_leaves_organizationId_leafIndex_key" ON "merkle_leaves"("organizationId", "leafIndex");

-- CreateIndex
CREATE UNIQUE INDEX "report_indices_txHash_key" ON "report_indices"("txHash");

-- CreateIndex
CREATE INDEX "report_indices_organizationId_idx" ON "report_indices"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "report_indices_organizationId_reportId_key" ON "report_indices"("organizationId", "reportId");

-- CreateIndex
CREATE UNIQUE INDEX "report_indices_organizationId_nullifierHash_key" ON "report_indices"("organizationId", "nullifierHash");

-- CreateIndex
CREATE INDEX "siwe_nonces_expiresAt_idx" ON "siwe_nonces"("expiresAt");

-- CreateIndex
CREATE INDEX "rate_limits_identifier_action_idx" ON "rate_limits"("identifier", "action");

-- CreateIndex
CREATE UNIQUE INDEX "rate_limits_identifier_action_windowStart_key" ON "rate_limits"("identifier", "action", "windowStart");

-- AddForeignKey
ALTER TABLE "invite_codes" ADD CONSTRAINT "invite_codes_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merkle_leaves" ADD CONSTRAINT "merkle_leaves_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_indices" ADD CONSTRAINT "report_indices_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
