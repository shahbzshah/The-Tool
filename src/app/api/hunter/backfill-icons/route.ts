import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { appDetails } from "@/lib/hunter/scraper";

export const maxDuration = 300;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * POST /api/hunter/backfill-icons — fill missing Play Store icons in
 * batches. Body: { limit?: number } (default 20, max 50). Only touches
 * scanned opportunities (source "hunter" or unset) with no thumbnail;
 * never overwrites an existing icon. Returns { processed, filled,
 * failed, remaining } — call again until remaining is 0.
 */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;

  const { limit } = await req.json().catch(() => ({}));
  const n = Math.min(Math.max(Number(limit) || 20, 1), 50);

  const where = {
    scanJob: { userId: auth.user.id },
    thumbnail: null,
    // source is non-nullable with a "hunter" default — scanned rows only.
    source: "hunter",
  };
  const rows = await prisma.opportunity.findMany({
    where,
    select: { id: true, appId: true },
    take: n,
  });

  let filled = 0;
  const failed: string[] = [];
  for (const row of rows) {
    const detail = await appDetails(row.appId);
    if (detail?.icon) {
      await prisma.opportunity.update({
        where: { id: row.id },
        data: { thumbnail: detail.icon },
      });
      filled++;
    } else {
      failed.push(row.appId);
    }
    // Be polite to Google between detail fetches.
    await sleep(500);
  }

  const remaining = await prisma.opportunity.count({ where });
  return NextResponse.json({ processed: rows.length, filled, failed, remaining });
}
