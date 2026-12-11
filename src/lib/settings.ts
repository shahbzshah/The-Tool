import { createCipheriv, createDecipheriv, createPublicKey, randomBytes, scryptSync } from "crypto";
import { prisma } from "@/lib/db";

/**
 * Encrypted app settings (API keys & secrets) stored in the DB.
 * Values are AES-256-GCM encrypted with a key derived from AUTH_SECRET,
 * so a DB leak alone doesn't expose them. A value saved in Settings wins
 * over the matching env var; an empty field falls back to it.
 */

const ALGO = "aes-256-gcm";

/**
 * The app's root secret. Prefers the AUTH_SECRET env var; otherwise generates
 * a cryptographically random secret once and persists it (unencrypted) in the
 * DB so the app works out of the box with no dashboard setup. Cached in
 * memory to avoid a DB hit per call.
 */
let cachedAppSecret: string | null = null;

export async function getAppSecret(): Promise<string> {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (cachedAppSecret) return cachedAppSecret;
  const row = await prisma.appSetting.findUnique({ where: { key: "APP_SECRET" } }).catch(() => null);
  if (row?.value) {
    cachedAppSecret = row.value;
    return cachedAppSecret;
  }
  const fresh = randomBytes(48).toString("base64");
  await prisma.appSetting.upsert({
    where: { key: "APP_SECRET" },
    create: { key: "APP_SECRET", value: fresh },
    update: { value: fresh },
  });
  cachedAppSecret = fresh;
  return fresh;
}

async function encKey(): Promise<Buffer> {
  const secret = await getAppSecret();
  return scryptSync(secret, "the-tool-settings", 32);
}

export async function encryptValue(plain: string): Promise<string> {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, await encKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

export async function decryptValue(stored: string): Promise<string> {
  const buf = Buffer.from(stored, "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const enc = buf.subarray(28);
  const decipher = createDecipheriv(ALGO, await encKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}

/** Setting keys the Settings page manages. */
export const SETTING_DEFS = [
  {
    key: "MEGAHAI_API_KEY",
    label: "MegahAI API Key",
    hint: "Powers all AI: analysis, Refine chat, doc generation. Copy the unified key from your MegahAI dashboard → Keys page.",
    secret: true,
    env: "MEGAHAI_API_KEY",
  },
  {
    key: "MEGAHAI_MODEL",
    label: "MegahAI Model (optional)",
    hint: "Defaults to auto (MegahAI picks the best available model) when empty.",
    secret: false,
    env: "MEGAHAI_MODEL",
  },
  {
    key: "VISION_MODEL",
    label: "Vision Model (optional)",
    hint: "Model used to read uploaded images and video frames. Empty means the MegahAI Model above (which itself defaults to auto).",
    secret: false,
    env: "VISION_MODEL",
  },
  {
    key: "CRON_PUBLIC_KEY",
    label: "Cron Public Key",
    hint: "Ed25519 public key (PEM). The daily watchlist job signs its requests with the matching private key — paste the public key here and the job authenticates without any shared secret.",
    secret: false,
    env: "CRON_PUBLIC_KEY",
    multiline: true,
  },
  {
    key: "JARVIS_API_KEY",
    label: "Jarvis API Key",
    hint: "Key Jarvis (OpenJarvis on Render) uses to ask The-Tool for the latest scan and top opportunities. Generate a random key, paste it here, and put the same value in Jarvis's Render env as THE_TOOL_API_KEY. Only Jarvis should ever hold this key.",
    secret: true,
    env: "JARVIS_API_KEY",
  },
  {
    key: "RESEND_API_KEY",
    label: "Resend API Key",
    hint: "For password-reset emails. Get a free key at resend.com (100 emails/day). Without this, the forgot-password flow can't send emails.",
    secret: true,
    env: "RESEND_API_KEY",
    multiline: false,
  },
  {
    key: "RESEND_FROM",
    label: "Resend From Address (optional)",
    hint: "Email address reset emails come from. Defaults to onboarding@resend.dev (only sends to your own email). Use a verified domain address to email anyone.",
    secret: true,
    env: "RESEND_FROM",
    multiline: false,
  },
  {
    key: "GITHUB_OAUTH_CLIENT_ID",
    label: "GitHub OAuth App Client ID",
    hint: "Create an OAuth App at github.com/settings/developers (Authorization callback URL: https://app-green-ten-35.vercel.app/api/github/callback) and paste its Client ID here. The app then offers one-tap GitHub connect on the Export page.",
    secret: false,
    env: "GITHUB_OAUTH_CLIENT_ID",
  },
  {
    key: "GITHUB_OAUTH_SECRET",
    label: "GitHub OAuth App Client Secret",
    hint: "From the same OAuth App. Stored encrypted; never shown again.",
    secret: true,
    env: "GITHUB_OAUTH_SECRET",
  },
  {
    key: "GITHUB_TOKEN",
    label: "GitHub Access Token",
    hint: "Set automatically when you connect GitHub from the Export page. You can also paste a personal access token with repo scope here instead of using OAuth.",
    secret: true,
    env: "GITHUB_TOKEN",
  },
  {
    key: "DEV_NO_AUTH_UNTIL",
    label: "Dev login bypass until (optional)",
    hint: "While this names a future time (ISO date, e.g. 2026-11-28T05:00:00Z), login is off and every visitor uses the app as the owner. Settings, GitHub and share links still need a real login. Empty means normal login.",
    secret: false,
    env: "DEV_NO_AUTH_UNTIL",
  },
] as const;

export type SettingKey = (typeof SETTING_DEFS)[number]["key"];

/** Read a setting: env var first, then the encrypted DB value. */
export async function getSetting(key: string): Promise<string | null> {
  // DB (Settings UI) takes precedence over env vars so the user can
  // override without touching the Vercel dashboard.
  try {
    const row = await prisma.appSetting.findUnique({ where: { key } });
    if (row?.value) return await decryptValue(row.value);
  } catch {
    // fall through to env
  }
  const def = SETTING_DEFS.find((d) => d.key === key);
  if (def?.env && process.env[def.env]) return process.env[def.env]!;
  return null;
}

/** Write an encrypted setting (empty string deletes it). */
export async function setSetting(key: string, plain: string): Promise<void> {
  if (!plain) {
    await prisma.appSetting.delete({ where: { key } }).catch(() => {});
    return;
  }
  const value = key === "CRON_PUBLIC_KEY" ? normalizePublicKeyPem(plain) : plain;
  if (key === "CRON_PUBLIC_KEY") {
    try {
      createPublicKey(value);
    } catch {
      throw new Error("Invalid public key: CRON_PUBLIC_KEY must be a valid PEM public key.");
    }
  }
  await prisma.appSetting.upsert({
    where: { key },
    create: { key, value: await encryptValue(value) },
    update: { value: await encryptValue(value) },
  });
}

/**
 * Rebuild a valid PEM block from a pasted Ed25519 public key, tolerating the
 * ways a paste can get mangled (notably: single-line <input> fields strip
 * newlines, so a 3-line PEM arrives as one long line and OpenSSL rejects it).
 * Non-PEM input is returned unchanged.
 */
export function normalizePublicKeyPem(pem: string): string {
  const m = pem.match(
    /-----BEGIN PUBLIC KEY-----\s*([A-Za-z0-9+/=\s]+?)\s*-----END PUBLIC KEY-----/
  );
  let b64: string;
  if (m) {
    b64 = m[1].replace(/\s+/g, "");
  } else {
    // Bare base64 without PEM markers (e.g. only the middle line was pasted).
    b64 = pem.replace(/\s+/g, "");
  }
  if (!/^[A-Za-z0-9+/=]+$/.test(b64) || b64.length === 0) return pem;
  const lines = b64.match(/.{1,64}/g) ?? [b64];
  return `-----BEGIN PUBLIC KEY-----\n${lines.join("\n")}\n-----END PUBLIC KEY-----\n`;
}

/** For the Settings UI: which keys are configured (never returns values). */
export async function settingsStatus(): Promise<
  { key: string; label: string; hint: string; secret: boolean; multiline: boolean; configured: boolean; fromEnv: boolean; updatedAt: string | null }[]
> {
  return Promise.all(
    SETTING_DEFS.map(async (d) => {
      const envSet = !!process.env[d.env];
      // Always read the DB row: a saved value overrides env at runtime
      // (getSetting reads DB first), so the status must show it. Before
      // this fix, an env-backed key never read the DB and the Settings
      // page kept saying "From env" after a successful save.
      const row = await prisma.appSetting.findUnique({ where: { key: d.key } }).catch(() => null);
      const hasDb = !!row?.value;
      const fromEnv = envSet && !hasDb;
      const configured = fromEnv || hasDb;
      const updatedAt = row?.updatedAt?.toISOString() ?? null;
      return { key: d.key, label: d.label, hint: d.hint, secret: d.secret, multiline: "multiline" in d && !!(d as { multiline?: boolean }).multiline, configured, fromEnv, updatedAt };
    })
  );
}
