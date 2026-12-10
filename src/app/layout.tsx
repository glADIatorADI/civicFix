import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { NavLinks } from "@/components/NavLinks";
import { DemoBanner } from "@/components/DemoBanner";
import { ServiceWorker } from "@/components/ServiceWorker";

export const metadata: Metadata = {
  title: { default: "CivicFix: report civic problems that get fixed", template: "%s · CivicFix" },
  description:
    "Snap a photo of a pothole, garbage dump or broken streetlight. CivicFix's AI agent finds the right municipal department, drafts the complaint, and follows up until it's fixed.",
  applicationName: "CivicFix",
  appleWebApp: { capable: true, title: "CivicFix", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#0b8a5b", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <header className="sticky top-0 z-20 border-b border-black/5 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
            <Link href="/" className="flex items-center gap-2 font-bold text-brand-700">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/icon-192.png" alt="" className="h-8 w-8" />
              CivicFix
            </Link>
            <NavLinks />
          </div>
        </header>
        <DemoBanner />
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
        <footer className="mx-auto w-full max-w-3xl px-4 pb-8 text-xs text-black/40">
          CivicFix drafts complaints; you file them. Helplines and portals are checked regularly, but please verify before filing. ·{" "}
          <Link href="/about" className="underline">How it works &amp; privacy</Link>
        </footer>
        <ServiceWorker />
      </body>
    </html>
  );
}
