"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md";

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  ghost: "btn-ghost",
  danger: "btn-danger",
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: "px-3 py-1.5 text-xs",
  md: "",
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner and disables the button while an async action runs. */
  loading?: boolean;
  href?: string;
  children: ReactNode;
};

/**
 * Design-system button. Variants map onto the Telemetry OS button classes
 * in globals.css; sizes only adjust padding/text. Use `loading` for async
 * actions so every action visibly shows its loading state.
 */
export default function Button({
  variant = "primary",
  size = "md",
  loading = false,
  href,
  children,
  className = "",
  disabled,
  ...rest
}: ButtonProps) {
  const cls = `${VARIANT_CLASS[variant]} ${SIZE_CLASS[size]} ${className}`.trim();
  const content = (
    <>
      {loading && (
        <span
          aria-hidden
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {children}
    </>
  );
  if (href) {
    return (
      <a href={href} className={cls} aria-disabled={loading || disabled}>
        {content}
      </a>
    );
  }
  return (
    <button
      type="button"
      className={cls}
      disabled={disabled || loading}
      {...rest}
    >
      {content}
    </button>
  );
}
