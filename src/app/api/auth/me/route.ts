import { NextResponse } from "next/server";
import { getEffectiveUser } from "@/lib/auth";

export async function GET(req: Request) {
  const user = await getEffectiveUser(req);
  if (!user) {
    return NextResponse.json({ user: null });
  }
  return NextResponse.json({ user });
}
