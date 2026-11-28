"use client";

import type { ReactNode } from "react";
import Button from "./button";

/** Centered empty state: Material Symbol icon + serif title + body + optional CTA. */
export function EmptyState({
  icon = "search_off",
  title,
  description,
  action,
  className = "",
}: {
  icon?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center px-6 py-10 text-center ${className}`}
    >
      <span
        aria-hidden
        className="material-symbols text-[40px] leading-none text-muted-foreground/60"
      >
        {icon}
      </span>
      <h3 className="mt-3 font-serif text-xl font-semibold text-foreground">{title}</h3>
      {description && (
        <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Same shape as EmptyState, with a Retry button. */
export function ErrorState({
  title = "Something went wrong",
  description,
  retryLabel = "Retry",
  onRetry,
  className = "",
}: {
  title?: string;
  description?: string;
  retryLabel?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center px-6 py-10 text-center ${className}`}
      role="alert"
    >
      <span
        aria-hidden
        className="material-symbols text-[40px] leading-none text-destructive/80"
      >
        error
      </span>
      <h3 className="mt-3 font-serif text-xl font-semibold text-foreground">{title}</h3>
      {description && (
        <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
      {onRetry && (
        <div className="mt-4">
          <Button variant="secondary" size="sm" onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Subtle loading state: a thin pulsing progress bar plus a mono label.
 * Reserve the same space as the content it replaces to avoid layout shift.
 */
export function LoadingState({
  label = "Loading…",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div className={`px-6 py-10 ${className}`} aria-live="polite">
      <div className="mx-auto max-w-md">
        <div className="h-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
        </div>
        <p className="mt-3 text-center font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
          {label}
        </p>
      </div>
    </div>
  );
}

/** Skeleton block reserving space while a card's content loads. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-muted ${className}`} />;
}
