"use client";

import type { ReactNode } from "react";
import SectionLabel from "./section-label";

export type CardProps = {
  /** Small-caps mono header label rendered above the body. */
  label?: ReactNode;
  /** Right-aligned header actions (buttons, pills). */
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
};

/**
 * Design-system card: cream surface, thin border, 12px radius, 24px
 * internal padding. Dark mode comes from the CSS variables.
 */
export default function Card({ label, actions, className = "", children }: CardProps) {
  return (
    <section className={`card-paper p-6 ${className}`}>
      {(label || actions) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          {label ? <SectionLabel>{label}</SectionLabel> : <span />}
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}
