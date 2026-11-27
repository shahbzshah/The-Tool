import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "./db";

const COOKIE_NAME = "tt_session";

async function getSecret(): Promise<Uint8Array> {
  const { getAppSecret } = await import("./settings");
  return new TextEncoder().encode(await getAppSecret());
}

export interface SessionUser {
  id: string;
  email: string;
  name?: string | null;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

/** Minimum password length enforced everywhere (signup, reset, admin reset). */
export const MIN_PASSWORD_LENGTH = 10;

/** Common/weak passwords that are never accepted. */
const COMMON_PASSWORDS = new Set([
  "password", "password1", "password123", "12345678", "123456789", "1234567890",
  "qwerty", "qwerty123", "abc123", "letmein", "welcome", "welcome123",
  "admin", "admin123", "administrator", "123456", "1234567", "11111111",
  "iloveyou", "monkey", "dragon", "master", "sunshine", "princess",
  "thetool", "hunter", "opportunity",
]);

/**
 * Validate a password. Returns an error message, or null if acceptable.
 * Rule: 10+ characters, not a common password, not all digits.
 */
export function validatePassword(password: string): string | null {
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  const lower = password.toLowerCase().trim();
  if (COMMON_PASSWORDS.has(lower)) {
    return "That password is too common — pick something harder to guess.";
  }
  if (/^\d+$/.test(password)) {
    return "Password can't be all numbers.";
  }
  return null;
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({ id: user.id, email: user.email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(await getSecret());
}

export async function getSessionUser(req: Request): Promise<SessionUser | null> {
  const cookie = req.headers
    .get("cookie")
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(COOKIE_NAME + "="));
  if (!cookie) return null;
  const token = decodeURIComponent(cookie.slice(COOKIE_NAME.length + 1));
  try {
    const { payload } = await jwtVerify(token, await getSecret());
    if (typeof payload.id !== "string" || typeof payload.email !== "string") {
      return null;
    }
    // Confirm the user still exists.
    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { id: true, email: true, name: true },
    });
    return user;
  } catch {
    return null;
  }
}

export function sessionCookie(token: string): string {
  return `${COOKIE_NAME}=${encodeURIComponent(
    token
  )}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}; Secure`;
}

export function clearSessionCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure`;
}

/**
 * Dev bypass (login off for a while): while the DEV_NO_AUTH_UNTIL value
 * (env var, or the same-named Settings entry) names a future time,
 * signed-out requests are treated as the owner; then login comes back on
 * its own. The Settings entry lets the bypass be switched on from the
 * Settings page with no dashboard. Value is an ISO date or epoch ms.
 */
function parseUntil(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const ms = /^\d+$/.test(trimmed) ? Number(trimmed) : Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

// DB value cached 60s so every API call doesn't add a settings read.
let cachedDbUntil: { value: number | null; at: number } | null = null;

export async function devNoAuthUntil(): Promise<number | null> {
  const fromEnv = parseUntil(process.env.DEV_NO_AUTH_UNTIL);
  if (fromEnv !== null) return fromEnv;
  const now = Date.now();
  if (cachedDbUntil && now - cachedDbUntil.at < 60_000) return cachedDbUntil.value;
  let value: number | null = null;
  try {
    const { getSetting } = await import("./settings");
    value = parseUntil(await getSetting("DEV_NO_AUTH_UNTIL"));
  } catch {
    value = null;
  }
  cachedDbUntil = { value, at: now };
  return value;
}

/** True while the dev login bypass is active. */
export async function isDevNoAuthActive(): Promise<boolean> {
  const until = await devNoAuthUntil();
  return until !== null && Date.now() < until;
}

/** The owner user row, or null. Used only by the dev bypass. */
async function getOwnerUser(): Promise<SessionUser | null> {
  const owner = (process.env.ADMIN_EMAIL || "megahent8@gmail.com").toLowerCase();
  return prisma.user.findFirst({
    where: { email: owner },
    select: { id: true, email: true, name: true },
  });
}

/** Session user, or the owner when the dev bypass is active. */
export async function getEffectiveUser(req: Request): Promise<SessionUser | null> {
  const user = await getSessionUser(req);
  if (user) return user;
  if (!await isDevNoAuthActive()) return null;
  return getOwnerUser();
}

/** Helper for protected routes: returns the user or an401 response. */
export async function requireUser(
  req: Request,
  opts?: { allowBypass?: boolean }
): Promise<
  { user: SessionUser; viaBypass?: boolean } | { response: NextResponse }
> {
  const user = await getSessionUser(req);
  if (user) return { user };
  // Sensitive routes pass allowBypass: false — they always need a real
  // session, even while the dev bypass is on (Settings holds the keys,
  // GitHub push/disconnect spend the shared token).
  if (opts?.allowBypass === false || !(await isDevNoAuthActive())) {
    return {
      response: NextResponse.json({ error: "Not signed in." }, { status: 401 }),
    };
  }
  const owner = await getOwnerUser();
  if (!owner) {
    return {
      response: NextResponse.json({ error: "Not signed in." }, { status: 401 }),
    };
  }
  return { user: owner, viaBypass: true };
}

/**
 * Owner email: always treated as admin, even if the isAdmin DB flag was
 * never set (e.g. accounts created before the admin column existed).
 * Override with the ADMIN_EMAIL env var.
 */
export function isOwnerEmail(email: string): boolean {
  const owner = (process.env.ADMIN_EMAIL || "megahent8@gmail.com").toLowerCase();
  return email.toLowerCase() === owner;
}

/** True if the user is an admin: DB flag or owner email. */
export async function isAdminUser(userId: string, email: string): Promise<boolean> {
  if (isOwnerEmail(email)) return true;
  const admin = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true },
  });
  return !!admin?.isAdmin;
}
