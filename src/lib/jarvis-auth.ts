import { getSetting } from "@/lib/settings";

/**
 * Verify a Jarvis (OpenJarvis) request to The-Tool.
 *
 * Jarvis authenticates with a dedicated bearer key — the JARVIS_API_KEY
 * setting (DB value wins, else the JARVIS_API_KEY env var). It is
 * deliberately separate from the cron keypair and CRON_SECRET: Jarvis must
 * never be able to call the cron-gated admin routes.
 *
 * Fail closed: no key configured, or a missing/mismatched header, is a
 * rejection. The key is never logged.
 */
export async function verifyJarvisAuth(
  req: Request
): Promise<"ok" | "not-configured" | "unauthorized"> {
  const expected = await getSetting("JARVIS_API_KEY");
  if (!expected) return "not-configured";
  const auth = req.headers.get("authorization") ?? "";
  const presented = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!presented || presented.length !== expected.length) return "unauthorized";
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ presented.charCodeAt(i);
  }
  return diff === 0 ? "ok" : "unauthorized";
}
