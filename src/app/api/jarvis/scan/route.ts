import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyJarvisAuth } from "@/lib/jarvis-auth";
import { loadWatchlistKeywords } from "@/lib/hunter/watchlist-keywords";
import { runKeywordScan } from "@/lib/hunter/run-keyword-scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * POST /api/jarvis/scan — trigger a watchlist scan from Jarvis.
 *
 * Same scan as the daily cron (`POST /api/hunter/watchlist`), same
 * 20-hour skip, but keyed by the dedicated JARVIS_API_KEY and capped at
 * 2 keywords per call so one invocation stays inside the function time
 * limit. Body: { keywords?: string[] } — each must be on the watchlist;
 * empty means the first 2 watchlist keywords. Returns what ran and the
 * top opportunities from the scanned keywords so Jarvis can report them
 * straight away.
 */
export async function POST(req: Request) {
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

  const effectiveKeywords = await loadWatchlistKeywords();
  let keywords = effectiveKeywords.slice(0, 2);
  const rawBody = await req.text();
  if (rawBody.trim()) {
    try {
      const body = JSON.parse(rawBody);
      if (Array.isArray(body?.keywords) && body.keywords.length > 0) {
        const wanted = body.keywords.map((k: unknown) => String(k)).slice(0, 2);
        keywords = effectiveKeywords.filter((k) => wanted.includes(k));
        if (!keywords.length) {
          return NextResponse.json({ error: "No matching keywords." }, { status: 400 });
        }
      }
    } catch {
      // malformed body — fall back to the first 2 keywords
    }
  }

  const users = await prisma.user.findMany({ select: { id: true } });
  let scanned = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const user of users) {
    for (const keyword of keywords) {
      try {
        const result = await runKeywordScan(user.id, keyword);
        if (result.status === "scanned") scanned++;
        else skipped++;
      } catch (err) {
        errors.push(`${keyword}: ${err instanceof Error ? err.message : "failed"}`);
      }
    }
  }

  // Top opportunities from the keywords this call covered, so Jarvis can
  // report the fresh results without a second round-trip.
  const topOpportunities = await prisma.opportunity.findMany({
    where: { scanJob: { keyword: { in: keywords } } },
    orderBy: { score: "desc" },
    take: 3,
    select: {
      title: true,
      appId: true,
      score: true,
      rating: true,
      installs: true,
      category: true,
      url: true,
    },
  });

  return NextResponse.json({
    ok: errors.length === 0,
    keywords,
    scanned,
    skipped,
    errors: errors.slice(0, 10),
    topOpportunities,
  });
}
