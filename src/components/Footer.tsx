import Link from "next/link";

/** Shared footer: trust links + the AI provider chip. Rendered in the
 *  root layout so it appears on every page, including the public share page. */
export default function Footer() {
  return (
    <footer className="print-hide border-t border-border bg-card-elevated">
      <div className="mx-auto flex w-full max-w-[1580px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-4 text-sm md:px-6">
        <nav aria-label="About this app" className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link href="/about" className="text-muted-foreground transition-colors hover:text-foreground">
            About
          </Link>
          <Link href="/methodology" className="text-muted-foreground transition-colors hover:text-foreground">
            Methodology
          </Link>
          <Link href="/privacy" className="text-muted-foreground transition-colors hover:text-foreground">
            Privacy
          </Link>
          <Link href="/contact" className="text-muted-foreground transition-colors hover:text-foreground">
            Contact
          </Link>
        </nav>
        <span className="ml-auto rounded-lg border border-border bg-muted px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
          AI: MegahAI
        </span>
      </div>
    </footer>
  );
}
