import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { appDetails } from "@/lib/hunter/scraper";

/**
 * POST /api/hunter/opportunities/[id]/backfill-icon — fetch the Play
 * Store icon for one opportunity that has none stored and save it.
 * Only fills a missing icon; never overwrites one that's already there.
 * Scanned opportunities only (source "hunter") — intake rows get their
 * thumbnail from the upload/link instead.
 */
export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;

  const opp = await prisma.opportunity.findFirst({
    where: { id: params.id, scanJob: { userId: auth.user.id } },
    select: { id: true, appId: true, source: true, thumbnail: true, iconUrl: true },
  });
  if (!opp) {
    return NextResponse.json({ error: "Opportunity not found." }, { status: 404 });
  }
  const existing = opp.thumbnail ?? opp.iconUrl ?? null;
  if (existing) {
    return NextResponse.json({ iconUrl: existing, filled: false });
  }
  if (opp.source && opp.source !== "hunter") {
    return NextResponse.json(
      { filled: false, error: "Not a Play Store scan." },
      { status: 400 }
    );
  }
  const detail = await appDetails(opp.appId);
  const icon = detail?.icon ?? null;
  if (!icon) {
    return NextResponse.json(
      { filled: false, error: "Play Store returned no icon for this app." },
      { status: 502 }
    );
  }
  await prisma.opportunity.update({
    where: { id: opp.id },
    data: { thumbnail: icon },
  });
  return NextResponse.json({ iconUrl: icon, filled: true });
}
