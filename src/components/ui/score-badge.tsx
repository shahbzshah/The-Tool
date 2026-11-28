"use client";

import type { ReactNode } from "react";
import { scoreTier } from "@/lib/hunter/ui";

export type TierTone = "high" | "medium" | "low" | "rust";

const TONE_CLASS: Record<TierTone, string> = {
  high: "border-score-high/40 bg-score-high/10 text-score-high",
  medium: "border-score-medium/40 bg-score-medium/10 text-score-medium",
  low: "border-score-low/40 bg-score-low/10 text-score-low",
  rust: "border-primary/40 bg-primary/10 text-primary",
};

/** Rust-tinted pill (8px radius) for tiers and statuses. */
export function TierPill({
  tone = "rust",
  children,
  className = "",
}: {
  tone?: TierTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`pill border font-medium ${TONE_CLASS[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function tierToneForScore(score: number | null | undefined): TierTone {
  const s = Math.round(score ?? 0);
  if (s >= 71) return "high";
  if (s >= 41) return "medium";
  return "low";
}

/**
 * Score badge: 0–100 number in mono + tier pill. Tier labels and
 * thresholds come from the app's real scoring (src/lib/hunter/ui.ts):
 * >= 71 High Opportunity, >= 41 Medium Score, else Low Score.
 */
export default function ScoreBadge({
  score,
  size = "md",
  tierLabel,
  className = "",
}: {
  score: number | null | undefined;
  size?: "sm" | "md" | "lg";
  /** Override the tier pill text (e.g. keep an existing "High Potential" label). */
  tierLabel?: string;
  className?: string;
}) {
  const tier = scoreTier(score);
  const numClass =
    size === "lg"
      ? "text-4xl"
      : size === "sm"
        ? "text-xl"
        : "text-3xl";
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <span className={`font-mono font-semibold leading-none text-foreground ${numClass}`}>
        {tier.score}
      </span>
      <span className="flex flex-col items-start gap-1">
        <span className="label-caps text-muted-foreground">/ 100</span>
        <TierPill tone={tierToneForScore(score)}>{tierLabel ?? tier.label}</TierPill>
      </span>
    </div>
  );
}
