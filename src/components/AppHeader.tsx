"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ONBOARD_EVENT } from "@/lib/shortcuts";
import { readJson } from "@/lib/api";
import QuotaIndicator from "@/components/QuotaIndicator";
import PipelineStepper, {
  PIPELINE_STEPS,
  pipelineStepFromPath,
} from "@/components/ui/stepper";
import { SlideOver } from "@/components/ui/modal";

/** Client-side admin check — mirrors the ADMIN_EMAIL default in src/lib/auth.ts.
 *  The Settings page itself stays server-gated; this only decides whether the
 *  gear icon shows. (If ADMIN_EMAIL is ever overridden by env, the gear hides
 *  for that admin — the page stays reachable directly and stays gated.) */
const OWNER_EMAIL = "megahent8@gmail.com";

type ProjectCtx = {
  projectId?: string;
  ideaId?: string;
  projectName?: string;
  ideaTitle?: string;
};

export default function AppHeader({ className = "" }: { className?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [dark, setDark] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [ctx, setCtx] = useState<ProjectCtx | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [stageMenuOpen, setStageMenuOpen] = useState(false);

  // Remember the last pipeline page so /settings keeps its highlight
  // instead of jumping back to Hunter.
  useEffect(() => {
    if (pathname !== "/settings") {
      try {
        sessionStorage.setItem("lastAppPath", pathname);
      } catch {
        /* ignore */
      }
    }
  }, [pathname]);
  const effectivePath =
    pathname === "/settings" && typeof window !== "undefined"
      ? sessionStorage.getItem("lastAppPath") || "/"
      : pathname;
  const current = pipelineStepFromPath(effectivePath);
  const isAdmin = !!email && email.toLowerCase() === OWNER_EMAIL;

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
    (async () => {
      try {
        const res = await fetch("/api/auth/me");
        if (!res.ok) return;
        const data = await res.json();
        if (data.user?.email) setEmail(data.user.email);
      } catch {
        /* not signed in */
      }
    })();
  }, []);

  // Resolve the current project/idea so completed stepper steps can link
  // backward and the second-row strip can name the project + idea.
  useEffect(() => {
    let cancelled = false;
    async function resolve() {
      const projectMatch = effectivePath.match(/^\/(refine|stitch)\/([^/?#]+)/);
      const ideaMatch = effectivePath.match(/^\/(docs|export)\/([^/?#]+)/);
      const ideaFromQuery =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("idea")
          : null;
      try {
        if (projectMatch) {
          const projectId = projectMatch[2];
          const ideaId = ideaFromQuery || undefined;
          let projectName: string | undefined;
          let ideaTitle: string | undefined;
          try {
            const d = await readJson(await fetch(`/api/projects/${projectId}`));
            projectName = d?.project?.name;
          } catch {
            /* leave unnamed */
          }
          if (ideaId) {
            try {
              const d = await readJson(await fetch(`/api/ideas/${ideaId}`));
              ideaTitle = d?.idea?.title;
            } catch {
              /* leave unnamed */
            }
          }
          if (!cancelled) setCtx({ projectId, ideaId, projectName, ideaTitle });
        } else if (ideaMatch) {
          const ideaId = ideaMatch[2];
          let projectId: string | undefined;
          let ideaTitle: string | undefined;
          let projectName: string | undefined;
          try {
            const d = await readJson(await fetch(`/api/ideas/${ideaId}`));
            projectId = d?.idea?.project?.id;
            ideaTitle = d?.idea?.title;
          } catch {
            /* leave unnamed */
          }
          if (projectId) {
            try {
              const d = await readJson(await fetch(`/api/projects/${projectId}`));
              projectName = d?.project?.name;
            } catch {
              /* leave unnamed */
            }
          }
          if (!cancelled) setCtx({ projectId, ideaId, projectName, ideaTitle });
        } else if (!cancelled) {
          setCtx(null);
        }
      } catch {
        if (!cancelled) setCtx(null);
      }
    }
    resolve();
    return () => {
      cancelled = true;
    };
  }, [effectivePath]);

  function toggleTheme() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // ignore
    }
    setDark(next);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setEmail(null);
    router.push("/login");
    router.refresh();
  }

  function openTour() {
    window.dispatchEvent(new Event(ONBOARD_EVENT));
  }

  // Backward-only stepper links (forward jumps stay blocked — the stepper
  // only renders links for completed steps).
  const stepLinks: Array<string | null> = [
    "/",
    ctx?.projectId
      ? `/refine/${ctx.projectId}${ctx.ideaId ? `?idea=${ctx.ideaId}` : ""}`
      : null,
    ctx?.projectId
      ? `/stitch/${ctx.projectId}${ctx.ideaId ? `?idea=${ctx.ideaId}` : ""}`
      : null,
    ctx?.ideaId ? `/docs/${ctx.ideaId}` : null,
    ctx?.ideaId ? `/export/${ctx.ideaId}` : null,
  ];

  const stageName = current >= 5 ? "History" : PIPELINE_STEPS[current];
  const showProjectStrip = current >= 1 && current <= 4 && (ctx?.projectName || ctx?.ideaTitle);

  return (
    <header className={`sticky top-0 z-40 border-b border-border bg-card-elevated ${className}`}>
      <div className="mx-auto flex w-full max-w-[1580px] items-center justify-between gap-4 px-4 py-2.5 md:px-6">
        <div className="flex min-w-0 items-center gap-6">
          {/* Wordmark — Ideas App / Telemetry OS */}
          <Link href="/" className="group flex shrink-0 items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded border border-primary bg-primary/10 font-serif text-lg font-bold text-primary">
              I
            </div>
            <div className="flex flex-col">
              <span className="font-serif text-lg font-semibold leading-none tracking-tight text-foreground transition-colors group-hover:text-primary">
                Ideas App
              </span>
              <span className="mt-0.5 font-mono text-[10px] uppercase leading-none tracking-[0.08em] text-muted-foreground">
                Telemetry OS
              </span>
            </div>
          </Link>

          {/* Pipeline stepper (desktop) — xl and up only: below that the
              full header (stepper + History + quota + email + sign out)
              is wider than the viewport and the History link slides
              underneath the quota chip. */}
          <nav className="hidden items-center gap-1.5 xl:flex" aria-label="Pipeline">
            <PipelineStepper current={current} links={stepLinks} />
            <span className="mx-1 h-4 w-px bg-border" />
            <Link
              href="/history"
              className={`label-caps flex items-center gap-1 rounded-md px-2 py-1 transition-colors ${
                current === 5 ? "text-primary" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              History
            </Link>
          </nav>
        </div>

        {/* Right utility controls (desktop) */}
        <div className="hidden shrink-0 items-center gap-2 md:gap-3 xl:flex">
          <QuotaIndicator />
          <button
            onClick={openTour}
            aria-label="Help and pipeline tour"
            title="Help — take the pipeline tour"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground"
          >
            <span aria-hidden className="material-symbols text-[20px] leading-none">
              help
            </span>
          </button>
          <button
            onClick={toggleTheme}
            aria-label="Toggle theme"
            title="Toggle theme"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground"
          >
            <span aria-hidden className="material-symbols text-[20px] leading-none">
              {dark ? "light_mode" : "dark_mode"}
            </span>
          </button>
          {isAdmin && (
            <Link
              href="/settings"
              aria-label="Settings"
              title="Settings"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground"
            >
              <span aria-hidden className="material-symbols text-[20px] leading-none">
                settings
              </span>
            </Link>
          )}
          {email && (
            <>
              {/* Email only from 2xl: at 1280–1535 the header needs every
                  pixel — showing the email there pushes History out of
                  view (measured on the live page at exactly 1280px). */}
              <span className="hidden h-4 w-px bg-border 2xl:inline" />
              <span
                className="hidden max-w-[180px] truncate font-mono text-xs text-muted-foreground 2xl:inline"
                title={email}
              >
                {email}
              </span>
              <button
                onClick={logout}
                className="btn-ghost px-3 py-1.5 text-xs"
                aria-label="Sign out"
              >
                Sign out
              </button>
            </>
          )}
        </div>

        {/* Mobile: hamburger */}
        <div className="flex shrink-0 items-center gap-2 xl:hidden">
          <QuotaIndicator />
          <button
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground"
          >
            <span aria-hidden className="material-symbols text-[22px] leading-none">
              menu
            </span>
          </button>
        </div>
      </div>

      {/* Mobile row 2: current stage pill with a dropdown of completed stages */}
      <div className="border-t border-border px-4 py-2 xl:hidden">
        <button
          type="button"
          aria-expanded={stageMenuOpen}
          onClick={() => setStageMenuOpen((v) => !v)}
          className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-sm"
        >
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
            Stage {Math.min(current + 1, 5)} of 5
          </span>
          <span className="font-medium text-foreground">· {stageName}</span>
          <span
            aria-hidden
            className={`material-symbols text-[18px] leading-none text-muted-foreground transition-transform ${stageMenuOpen ? "rotate-180" : ""}`}
          >
            expand_more
          </span>
        </button>
        {stageMenuOpen && (
          <div className="mt-2 flex flex-col gap-1 rounded-xl border border-border bg-card p-2">
            {PIPELINE_STEPS.map((label, i) => {
              const isActive = i === current;
              const isDone = i < current;
              const href = isDone ? stepLinks[i] : null;
              const row = (
                <>
                  <span className="font-mono text-[11px]">{i + 1}</span>
                  <span>{label}</span>
                  {isActive && (
                    <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.08em] text-primary">
                      Current
                    </span>
                  )}
                  {isDone && (
                    <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.08em] text-score-high">
                      Done
                    </span>
                  )}
                  {!isActive && !isDone && (
                    <span aria-hidden className="material-symbols ml-auto text-[14px] leading-none text-muted-foreground/70">
                      lock
                    </span>
                  )}
                </>
              );
              const cls =
                "flex items-center gap-2 rounded-lg px-3 py-2 text-sm " +
                (isActive
                  ? "font-semibold text-foreground"
                  : isDone
                    ? "text-foreground hover:bg-muted"
                    : "text-muted-foreground/70");
              return href ? (
                <Link key={label} href={href} className={cls} onClick={() => setStageMenuOpen(false)}>
                  {row}
                </Link>
              ) : (
                <span key={label} className={cls}>
                  {row}
                </span>
              );
            })}
            <Link
              href="/history"
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => setStageMenuOpen(false)}
            >
              <span className="font-mono text-[11px]">↺</span>
              <span>History</span>
            </Link>
          </div>
        )}
      </div>

      {/* Second row (inside a project, stages 2–5): project + idea + back link */}
      {showProjectStrip && (
        <div className="border-t border-border">
          <div className="mx-auto flex w-full max-w-[1580px] items-center gap-3 px-4 py-1.5 text-sm md:px-6">
            <Link href="/" className="shrink-0 text-muted-foreground transition-colors hover:text-primary">
              ← Back to Hunter
            </Link>
            <span className="h-3 w-px shrink-0 bg-border" />
            {ctx?.projectName && (
              <span className="truncate font-serif font-semibold text-foreground">
                {ctx.projectName}
              </span>
            )}
            {ctx?.ideaTitle && (
              <span className="min-w-0 truncate text-muted-foreground">
                {ctx.projectName ? "· " : ""}
                {ctx.ideaTitle}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Mobile hamburger drawer */}
      <SlideOver open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Menu">
        <div className="flex flex-col gap-5">
          <div>
            <p className="label-caps mb-2 text-muted-foreground">Pipeline</p>
            <PipelineStepper current={current} links={stepLinks} className="flex-wrap gap-y-2" />
            <Link
              href="/history"
              onClick={() => setDrawerOpen(false)}
              className="label-caps mt-3 inline-block text-muted-foreground hover:text-foreground"
            >
              History →
            </Link>
          </div>
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                openTour();
              }}
              className="btn-ghost justify-start"
            >
              <span aria-hidden className="material-symbols text-[18px] leading-none">
                help
              </span>
              Pipeline tour
            </button>
            <button type="button" onClick={toggleTheme} className="btn-ghost justify-start">
              <span aria-hidden className="material-symbols text-[18px] leading-none">
                {dark ? "light_mode" : "dark_mode"}
              </span>
              {dark ? "Switch to light" : "Switch to dark"}
            </button>
            {isAdmin && (
              <Link href="/settings" onClick={() => setDrawerOpen(false)} className="btn-ghost justify-start">
                <span aria-hidden className="material-symbols text-[18px] leading-none">
                  settings
                </span>
                Settings
              </Link>
            )}
          </div>
          {email && (
            <div className="border-t border-border pt-4">
              <p className="truncate font-mono text-xs text-muted-foreground" title={email}>
                {email}
              </p>
              <button type="button" onClick={logout} className="btn-ghost mt-3">
                Sign out
              </button>
            </div>
          )}
        </div>
      </SlideOver>
    </header>
  );
}
