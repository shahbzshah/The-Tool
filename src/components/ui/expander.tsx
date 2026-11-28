"use client";

import { useState, type ReactNode } from "react";

/**
 * Progressive disclosure: a button row with a chevron that expands /
 * collapses the body. Used for methodology notes, decisions logs and
 * history lists.
 */
export default function Expander({
  title,
  defaultOpen = false,
  badge,
  children,
  className = "",
}: {
  title: ReactNode;
  defaultOpen?: boolean;
  badge?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 rounded-lg px-1 py-2 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">{title}</span>
          {badge}
        </span>
        <span
          aria-hidden
          className={`material-symbols shrink-0 text-[18px] leading-none text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        >
          expand_more
        </span>
      </button>
      {open && <div className="pt-1">{children}</div>}
    </div>
  );
}
