import type { Metadata } from "next";
import { Newsreader, Inter, JetBrains_Mono } from "next/font/google";
import HeaderSwitch from "@/components/HeaderSwitch";
import Footer from "@/components/Footer";
import Onboarding from "@/components/Onboarding";
import ShortcutProvider from "@/components/ShortcutProvider";
import { ToastViewport } from "@/components/ui/toast";
import "./globals.css";

const noFlashScript = `(function(){try{if(localStorage.getItem('theme')==='dark'){document.documentElement.classList.add('dark')}}catch(e){}})()`;

const display = Newsreader({
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
});

const sans = Inter({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const mono = JetBrains_Mono({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Ideas App — Idea to App Pipeline",
  description:
    "Generate app ideas with AI + trends, create Stitch prompts, and export full documentation for AI coding tools.",
  icons: { icon: "/icon.svg" },
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${display.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link
          rel="preload"
          href="/fonts/material-symbols-outlined.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <script dangerouslySetInnerHTML={{ __html: noFlashScript }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <HeaderSwitch />
        <main className="flex-1">{children}</main>
        <Footer />
        <Onboarding />
        <ToastViewport />
        <ShortcutProvider />
      </body>
    </html>
  );
}
