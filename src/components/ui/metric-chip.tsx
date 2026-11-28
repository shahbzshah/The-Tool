"use client";

import type { ReactNode } from "react";
import Tooltip from "./tooltip";

/**
 * Compact metric: small-caps label (with an optional tooltip explaining
 * the number) over a mono value. Used for stat strips everywhere.
 */
export default function MetricChip({
  label,
  value,
  tooltip,
  hint,
  className = "",
}: {
  label: string;
  value: ReactNode;
  tooltip?: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      <div className="flex items-center gap-1">
        <span className="label-caps truncate text-muted-foreground">{label}</span>
        {tooltip && (
          <Tooltip content={tooltip}>
            <span
              className="material-symbols shrink-0 cursor-help text-[14px] leading-none text-muted-foreground/70"
              aria-label={`${label}: ${tooltip}`}
            >
              info
            </span>
          </Tooltip>
        )}
      </div>
      <div className="mt-1 font-mono text-xl font-semibold leading-none text-foreground">
        {value}
      </div>
      {hint && <div className="mt-1 truncate text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}
