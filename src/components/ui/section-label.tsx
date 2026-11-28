"use client";

import type { ReactNode } from "react";

/** Small-caps mono section label (10px, uppercase, 0.08em tracking). */
export default function SectionLabel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <span className={`label-caps text-muted-foreground ${className}`}>{children}</span>;
}
