"use client";

import { useEffect, useState } from "react";

type ToastItem = { id: number; message: string; kind: "info" | "success" };

let nextId = 1;
const listeners = new Set<(item: ToastItem) => void>();

/**
 * Show a small toast ("Link copied", "Saved", "Idea updated from your
 * chat"). No provider needed — the module holds the subscriber list and
 * <ToastViewport/> (rendered once in the root layout) displays them.
 */
export function toast(message: string, kind: ToastItem["kind"] = "info") {
  const item = { id: nextId++, message, kind };
  listeners.forEach((fn) => fn(item));
}

export function ToastViewport() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    const add = (item: ToastItem) => {
      setItems((prev) => [...prev.slice(-2), item]);
      window.setTimeout(() => {
        setItems((prev) => prev.filter((t) => t.id !== item.id));
      }, 3500);
    };
    listeners.add(add);
    return () => {
      listeners.delete(add);
    };
  }, []);
  if (items.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 left-1/2 z-[90] flex w-full max-w-sm -translate-x-1/2 flex-col items-center gap-2 px-4 sm:left-auto sm:right-4 sm:translate-x-0 sm:items-end sm:px-0"
    >
      {items.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-center gap-2 rounded-lg border border-border bg-card-elevated px-4 py-2.5 text-sm text-foreground shadow-lg"
        >
          <span
            aria-hidden
            className={`material-symbols text-[18px] leading-none ${t.kind === "success" ? "text-score-high" : "text-primary"}`}
          >
            {t.kind === "success" ? "check_circle" : "info"}
          </span>
          {t.message}
        </div>
      ))}
    </div>
  );
}
