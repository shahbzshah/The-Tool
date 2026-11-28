"use client";

/**
 * Session-expiry handling for client pages.
 *
 * apiFetch(url, init, opts) behaves like fetch, except on a 401 it snapshots
 * in-progress state to sessionStorage (keyed by the current location) and
 * redirects to /login?next=<encoded location>. After the user signs in, the
 * destination page calls consumeSavedState(locationKey) to restore the draft.
 */

const PREFIX = "tt:saved-state:";

/** Location key — pathname plus query so ?idea=... refine pages restore correctly. */
export function locationKey(): string {
  return window.location.pathname + window.location.search;
}

type ApiFetchOpts = {
  /** In-progress state to snapshot if the session expired (e.g. unsent draft + messages). */
  snapshot?: unknown;
  /**
   * Redirect to /login on a 401 (default true). Pass false for status
   * probes that must degrade gracefully instead — e.g. the Export page's
   * GitHub status check, which 401s for signed-out/bypass visitors and
   * must only hide the upload section, never bounce the whole page.
   */
  redirectOn401?: boolean;
};

/**
 * fetch wrapper with session-expiry handling. On 401:
 *   1. saves opts.snapshot under the current location key,
 *   2. redirects to /login?next=<encoded location>.
 * Returns the response unchanged otherwise (never throws on 401 — the
 * redirect replaces the page).
 */
export async function apiFetch(
  url: string,
  init?: RequestInit,
  opts: ApiFetchOpts = {}
): Promise<Response> {
  const res = await fetch(url, init);
  if (res.status === 401 && opts.redirectOn401 !== false && typeof window !== "undefined") {
    try {
      sessionStorage.setItem(
        PREFIX + locationKey(),
        JSON.stringify({
          at: Date.now(),
          snapshot: opts.snapshot ?? null,
        })
      );
    } catch {
      // storage full/blocked — the login redirect still carries `next`
    }
    window.location.href = `/login?next=${encodeURIComponent(locationKey())}`;
  }
  return res;
}

/**
 * Parse a response as JSON, tolerating an empty body. Some server failures
 * (an uncaught throw in a route handler) come back as a bare 500 with no
 * body — calling res.json() on that throws "Unexpected end of JSON input"
 * and the raw browser error leaks into the UI. Returns null when there is
 * nothing to parse; callers use `(await readJson(res)) ?? {}` so a null
 * body degrades to the fallback message instead of a raw TypeError.
 */
export async function readJson(res: Response): Promise<any | null> {
  const text = await res.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Reads (and clears) the state snapshot saved for a location key.
 * Call it from a page after login succeeds; returns the snapshot or null.
 */
export function consumeSavedState(locationKey: string): unknown | null {
  try {
    const raw = sessionStorage.getItem(PREFIX + locationKey);
    if (!raw) return null;
    sessionStorage.removeItem(PREFIX + locationKey);
    const parsed = JSON.parse(raw);
    // Ignore stale snapshots older than a day.
    if (
      typeof parsed?.at !== "number" ||
      Date.now() - parsed.at > 24 * 3600_000
    ) {
      return null;
    }
    return parsed.snapshot ?? null;
  } catch {
    return null;
  }
}
