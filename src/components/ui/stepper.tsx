"use client";

import Link from "next/link";

export const PIPELINE_STEPS = ["Hunter", "Refine", "Design", "Docs", "Export"] as const;

export type PipelineStepperProps = {
  /** 0-based index of the active stage. */
  current: number;
  /**
   * Backward-navigation hrefs, one per step (null = no link). Completed
   * steps render as links only when an href is given; the active and
   * future steps never link (forward jumps stay blocked).
   */
  links?: Array<string | null>;
  className?: string;
};

/**
 * The numbered 1–5 header stepper. Completed steps show a tick and link
 * backward when an href is supplied; the active step gets a rust-red
 * underline and bold text; future steps are muted with a lock icon.
 */
export default function PipelineStepper({
  current,
  links,
  className = "",
}: PipelineStepperProps) {
  return (
    <nav aria-label="Pipeline" className={`flex items-center gap-1 ${className}`}>
      {PIPELINE_STEPS.map((label, i) => {
        const isActive = i === current;
        const isDone = i < current;
        const href = isDone ? links?.[i] ?? null : null;
        const inner = (
          <>
            {isDone ? (
              <span
                aria-hidden
                className="material-symbols text-[13px] leading-none text-score-high"
              >
                check
              </span>
            ) : !isActive ? (
              <span aria-hidden className="material-symbols text-[13px] leading-none">
                lock
              </span>
            ) : (
              <span className="text-[10px]">{String(i + 1).padStart(2, "0")}</span>
            )}
            <span>{i + 1}</span>
            <span>{label}</span>
          </>
        );
        const cls = `flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.08em] ${
          isActive
            ? "border-b-2 border-primary font-semibold text-foreground"
            : isDone
              ? "text-foreground hover:bg-muted"
              : "text-muted-foreground/70"
        }`;
        return (
          <span key={label} className="flex items-center gap-1">
            {i > 0 && (
              <span aria-hidden className="text-muted-foreground/50">
                ›
              </span>
            )}
            {href ? (
              <Link href={href} className={cls} title={`Back to ${label}`}>
                {inner}
              </Link>
            ) : (
              <span className={cls} aria-current={isActive ? "step" : undefined}>
                {inner}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

/** 0-based pipeline step for a pathname (5 = History, treated as after Export). */
export function pipelineStepFromPath(pathname: string): number {
  if (pathname.startsWith("/refine")) return 1;
  if (pathname.startsWith("/stitch")) return 2;
  if (pathname.startsWith("/docs")) return 3;
  if (pathname.startsWith("/export")) return 4;
  if (pathname.startsWith("/history")) return 5;
  return 0;
}
