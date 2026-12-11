import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyJarvisAuth } from "@/lib/jarvis-auth";
import { loadWatchlistKeywords } from "@/lib/hunter/watchlist-keywords";
import { AI_DAILY_QUOTA } from "@/lib/ai-quota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/jarvis/brief — the Jarvis bridge (read-only).
 *
 * Jarvis calls this with `Authorization: Bearer <JARVIS_API_KEY>` and gets
 * a compact brief it can report to Megah in plain words: the last
 * watchlist run, the latest scans, the top opportunities by score, and
 * AI usage. No AI is called, nothing is written, nothing is triggered.
 * A scan trigger is a separate endpoint (POST /api/jarvis/scan).
 */
export async function GET(req: Request) {
  const auth = await verifyJarvisAuth(req);
  if (auth === "not-configured") {
    return NextResponse.json(
      { error: "Jarvis bridge not configured — set JARVIS_API_KEY in Settings." },
      { status: 503 }
    );
  }
  if (auth !== "ok") {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const [lastRunRaw, latestScans, topOpportunities, totalOpps, bookmarked, aiCalls, keywords] =
    await Promise.all([
      // Last daily watchlist run, recorded by the watchlist route.
      prisma.appSetting.findUnique({ where: { key: "WATCHLIST_LAST_RUN" } }),
      prisma.scanJob.findMany({
        where: { status: "completed" },
        orderBy: { finishedAt: "desc" },
        take: 5,
        select: { keyword: true, status: true, resultsCount: true, finishedAt: true },
      }),
      prisma.opportunity.findMany({
        orderBy: { score: "desc" },
        take: 5,
        select: {
          title: true,
          appId: true,
          score: true,
          rating: true,
          installs: true,
          category: true,
          url: true,
          isBookmarked: true,
          updatedAt: true,
        },
      }),
      prisma.opportunity.count(),
      prisma.opportunity.count({ where: { isBookmarked: true } }),
      prisma.aiUsage.count({
        where: { createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
      }),
      loadWatchlistKeywords().catch(() => [] as string[]),
    ]);

  let lastRun: { ok: boolean; at: string; error?: string } | null = null;
  if (lastRunRaw?.value) {
    try {
      const parsed = JSON.parse(lastRunRaw.value);
      if (parsed && typeof parsed.ok === "boolean" && typeof parsed.at === "string") {
        lastRun = parsed;
      }
    } catch {
      // stale/corrupt run record — report as unknown, not a failure
    }
  }

  return NextResponse.json({
    ok: true,
    generatedAt: new Date().toISOString(),
    watchlist: { lastRun, keywords },
    latestScans: latestScans.map((s) => ({
      keyword: s.keyword,
      status: s.status,
      resultsCount: s.resultsCount,
      finishedAt: s.finishedAt?.toISOString() ?? null,
    })),
    topOpportunities: topOpportunities.map((o) => ({
      title: o.title,
      appId: o.appId,
      score: o.score,
      rating: o.rating,
      installs: o.installs,
      category: o.category,
      url: o.url,
      isBookmarked: o.isBookmarked,
      updatedAt: o.updatedAt.toISOString(),
    })),
    counts: { opportunities: totalOpps, bookmarked },
    ai: { callsLast24h: aiCalls, dailyQuota: AI_DAILY_QUOTA },
  });
}
