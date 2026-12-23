import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

interface BackfillResult {
  processed: number;
  skipped: number;
  created: number;
}

async function backfillStatusHistory(): Promise<BackfillResult> {
  const result: BackfillResult = { processed: 0, skipped: 0, created: 0 };

  const reports = await prisma.reportIndex.findMany({
    select: {
      id: true,
      investigationStatus: true,
      submittedAt: true,
      _count: {
        select: { statusHistory: true },
      },
    },
  });

  for (const report of reports) {
    result.processed++;

    if (report._count.statusHistory > 0) {
      result.skipped++;
      continue;
    }

    await prisma.reportStatusHistory.create({
      data: {
        reportId: report.id,
        fromStatus: null,
        toStatus: report.investigationStatus,
        changedByRole: "SYSTEM",
        publicNote: null,
        createdAt: report.submittedAt,
      },
    });

    result.created++;
  }

  return result;
}

async function main(): Promise<void> {
  try {
    const result = await backfillStatusHistory();
    process.stdout.write(
      `Backfill complete: ${result.processed} processed, ${result.skipped} skipped, ${result.created} created\n`
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  process.stderr.write(`Backfill failed: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
});
