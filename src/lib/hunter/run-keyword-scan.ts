import { prisma } from "@/lib/db";
import { scanKeyword } from "@/lib/hunter/scraper";
import {
  rankScan,
  recordSnapshots,
  playUpdatedString,
  type RankedOpportunity,
} from "@/lib/hunter/persistScan";
import { COMPOSITE_WEIGHTS } from "@/lib/hunter/composite";

/**
 * Run one watchlist scan for one user and one keyword — the unit of work
 * shared by the daily cron (`POST /api/hunter/watchlist`) and the Jarvis
 * bridge (`POST /api/jarvis/scan`).
 *
 * Skips when the keyword was already scanned for this user in the last
 * 20 hours. Otherwise creates a ScanJob, scrapes + ranks, and persists
 * (dedupe by appId: update the existing row with the fresh score and
 * re-link it to the new job, preserving the user's bookmark). On failure
 * the job is marked failed and the error is rethrown for the caller to
 * record.
 */
export async function runKeywordScan(
  userId: string,
  keyword: string
): Promise<{ status: "scanned"; resultsCount: number } | { status: "skipped" }> {
  const since = new Date(Date.now() - 20 * 3600 * 1000);
  const recent = await prisma.scanJob.findFirst({
    where: { userId, keyword, createdAt: { gte: since } },
  });
  if (recent) return { status: "skipped" };

  const job = await prisma.scanJob.create({
    data: {
      keyword,
      status: "running",
      startedAt: new Date(),
      userId,
    },
  });

  try {
    const details = await scanKeyword(keyword, 30, 20);
    const ranked = await rankScan(keyword, details);
    // Dedupe: re-scanning a keyword must not create duplicate rows for
    // the same app. Update the existing opportunity (fresh score,
    // re-link to this job) instead, preserving the user's bookmark.
    const toRow = (s: RankedOpportunity) => ({
      appId: s.detail.appId,
      title: s.detail.title,
      rating:
        s.detail.score != null && Number.isFinite(Number(s.detail.score))
          ? Number(s.detail.score)
          : null,
      installs: s.detail.installs ?? null,
      installsMin: parseInstallsMin(s.detail.installs),
      reviewsCount: Number.isFinite(Number(s.detail.reviews ?? 0))
        ? BigInt(Number(s.detail.reviews ?? 0))
        : BigInt(0),
      // Defence in depth: compositeScore already guards NaN, but a
      // NaN Float here would fail the whole keyword's persist.
      score: Number.isFinite(s.composite.score) ? s.composite.score : 0,
      category: s.detail.genre ?? null,
      summary: s.summary,
      thumbnail: s.detail.icon ?? null,
      url: `https://play.google.com/store/apps/details?id=${s.detail.appId}`,
      breakdown: JSON.stringify({
        legacy: { ...s.legacy.breakdown, opportunity: s.legacy.opportunity },
        legacyGapScore: s.legacy.opportunity,
        composite: {
          score: s.composite.score,
          components: s.composite.components,
          weights: COMPOSITE_WEIGHTS,
          confidence: s.composite.confidence,
          confidenceNote: s.composite.confidenceNote,
          missing: s.composite.missing,
        },
        wedge: s.wedge,
        velocity: s.velocity,
        isRising: s.isRising,
      }),
      offersIap: s.detail.offersIAP ?? null,
      containsAds: s.detail.adSupported ?? null,
      priceText: s.detail.priceText ?? null,
      playUpdated: playUpdatedString(s.detail),
      velocityPerDay: Number.isFinite(s.velocity.perDay)
        ? s.velocity.perDay
        : null,
      deltaRatings30: Number.isFinite(s.velocity.delta30)
        ? s.velocity.delta30
        : null,
      isRising: s.isRising,
    });
    // Dedupe ranked by appId first (scraper can return the same app twice).
    const seen = new Set<string>();
    const uniqueRanked = ranked.filter((s) => {
      if (seen.has(s.detail.appId)) return false;
      seen.add(s.detail.appId);
      return true;
    });
    const existing = await prisma.opportunity.findMany({
      where: {
        appId: { in: uniqueRanked.map((s) => s.detail.appId) },
        scanJob: { userId, keyword },
      },
      select: { id: true, appId: true },
    });
    // Collapse duplicate existing rows per appId to avoid P2002.
    const existingIds = new Map<string, string>();
    const dupIds: string[] = [];
    for (const e of existing) {
      if (existingIds.has(e.appId)) dupIds.push(e.id);
      else existingIds.set(e.appId, e.id);
    }
    if (dupIds.length > 0) {
      await prisma.opportunityAnalysis.deleteMany({
        where: { opportunityId: { in: dupIds } },
      });
      await prisma.opportunity.deleteMany({ where: { id: { in: dupIds } } });
    }
    const creates: ({ scanJobId: string } & ReturnType<typeof toRow>)[] = [];
    for (const s of uniqueRanked) {
      const row = toRow(s);
      const id = existingIds.get(s.detail.appId);
      if (id) {
        // Relation form, not the scanJobId scalar: the scalar is
        // rejected by the deployed client's update validation
        // ("Unknown argument `scanJobId`, did you mean `scanJob`?").
        await prisma.opportunity.update({
          where: { id },
          data: { scanJob: { connect: { id: job.id } }, ...row },
        });
      } else {
        creates.push({ scanJobId: job.id, ...row });
      }
    }
    if (creates.length > 0) {
      await prisma.opportunity.createMany({ data: creates });
    }
    // Today's snapshot + score history for the sparkline.
    // Best-effort — history recording must never break a scan.
    await recordSnapshots(uniqueRanked, keyword);
    try {
      await prisma.opportunityScoreHistory.createMany({
        data: uniqueRanked.map((s) => ({
          userId,
          appId: s.detail.appId,
          score: s.composite.score,
          scanJobId: job.id,
        })),
      });
    } catch (histErr) {
      console.warn(
        `[runKeywordScan] score history recording failed for ${keyword}:`,
        histErr
      );
    }
    await prisma.scanJob.update({
      where: { id: job.id },
      data: {
        status: "completed",
        resultsCount: ranked.length,
        finishedAt: new Date(),
      },
    });
    return { status: "scanned", resultsCount: ranked.length };
  } catch (err) {
    await prisma.scanJob.update({
      where: { id: job.id },
      data: {
        status: "failed",
        error: err instanceof Error ? err.message : "Scan failed",
        finishedAt: new Date(),
      },
    });
    throw err;
  }
}

/**
 * Parse the numeric floor out of a Play Store installs string like
 * "5,000,000+" (→ 5000000n). The "+" means "at least", so the parsed
 * number is the floor. Returns null when there is no parseable number.
 */
function parseInstallsMin(installs: string | null | undefined): bigint | null {
  if (!installs) return null;
  const digits = installs.replace(/[^\d]/g, "");
  if (!digits) return null;
  return BigInt(digits);
}
