import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { loadWatchlistKeywords } from "@/lib/hunter/watchlist-keywords";
import { runKeywordScan } from "@/lib/hunter/run-keyword-scan";
import { requireUser } from "@/lib/auth";
import { sweepStaleJobs } from "@/lib/scan-jobs";
import { getSetting, setSetting } from "@/lib/settings";
import { verifyCronAuth } from "@/lib/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * POST /api/hunter/watchlist — run the daily automatic watchlist scans.
 * Runs one scan per seed keyword for every user, skipping keywords already
 * scanned in the last 20 hours. Keywords are user-editable in Settings /
 * the Hunter dashboard and fall back to the hardcoded defaults.
 */

/** Record the outcome of a watchlist run so GET can report it. */
async function recordLastRun(ok: boolean, error?: string): Promise<void> {
  try {
    const payload: { ok: boolean; at: string; error?: string } = {
      ok,
      at: new Date().toISOString(),
    };
    if (error) payload.error = error;
    await setSetting("WATCHLIST_LAST_RUN", JSON.stringify(payload));
  } catch (err) {
    // Run logging must never take down the scan itself.
    console.error("[watchlist] recordLastRun failed:", err instanceof Error ? err.message : err);
  }
}

export async function POST(req: Request) {
  // Read the raw body once: it feeds both the signature check (body-bound
  // format hashes the exact bytes) and the keyword parsing below.
  const rawBody = await req.text();

  if (!(await verifyCronAuth(req, rawBody))) {
    await recordLastRun(false, "Unauthorized");
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  await sweepStaleJobs();

  const users = await prisma.user.findMany({ select: { id: true } });
  if (!users.length) {
    await recordLastRun(true);
    return NextResponse.json({ ok: true, scanned: 0, note: "no users yet" });
  }

  // Effective keywords: custom setting if the user edited it, else defaults.
  const effectiveKeywords = await loadWatchlistKeywords();

  // Optional body { keywords: [...] } to scan only a batch — the daily cron
  // calls the endpoint in batches so no single invocation exceeds the
  // function time limit. The batch filters against the effective list.
  let keywords = effectiveKeywords;
  const trimmed = rawBody.trim();
  if (trimmed) {
    try {
      const body = JSON.parse(trimmed);
      if (Array.isArray(body?.keywords) && body.keywords.length > 0) {
        const wanted = new Set(body.keywords.map((k: unknown) => String(k)));
        keywords = effectiveKeywords.filter((k) => wanted.has(k));
        if (!keywords.length) {
          await recordLastRun(false, "No matching keywords");
          return NextResponse.json({ error: "No matching keywords." }, { status: 400 });
        }
      }
    } catch {
      // no body — scan all
    }
  }

  let scanned = 0;
  const errors: string[] = [];

  for (const user of users) {
    for (const keyword of keywords) {
      try {
        const result = await runKeywordScan(user.id, keyword);
        if (result.status === "scanned") scanned++;
      } catch (err) {
        errors.push(`${keyword}: ${err instanceof Error ? err.message : "failed"}`);
      }
    }
  }

  const ok = errors.length === 0;
  await recordLastRun(ok, ok ? undefined : errors[0]);
  return NextResponse.json({ ok, scanned, errors: errors.slice(0, 10) });
}

/**
 * GET /api/hunter/watchlist — report the outcome of the most recent
 * watchlist run. Signed-in users only; lastRun is null if none recorded.
 */
export async function GET(req: Request) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;

  const raw = await getSetting("WATCHLIST_LAST_RUN");
  let lastRun: unknown = null;
  if (raw) {
    try {
      lastRun = JSON.parse(raw);
    } catch {
      lastRun = null;
    }
  }
  return NextResponse.json({ ok: true, lastRun });
}
