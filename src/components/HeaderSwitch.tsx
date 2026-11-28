"use client";

import { usePathname } from "next/navigation";
import AppHeader from "./AppHeader";

/**
 * The AppHeader owns every screen size now (its own mobile two-row bar +
 * hamburger drawer replaced the Hunter page's TopAppBar), so it renders
 * everywhere except public share pages, which render without app chrome.
 */
export default function HeaderSwitch() {
  const pathname = usePathname();
  // Public share pages render without auth and without the app chrome.
  if (pathname.startsWith("/share")) return null;
  return <AppHeader />;
}
