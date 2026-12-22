import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Figtree, Marcellus, Noto_Nastaliq_Urdu } from "next/font/google";
import tokens from "@/styles/brand-tokens.json";
import "./globals.css";

// Fonts are downloaded at build time and served from this site (no request to Google from the browser).
const marcellus = Marcellus({ weight: "400", subsets: ["latin"], variable: "--font-marcellus", display: "swap" });
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });
// Urdu is only used for a few phrases, so it is not preloaded.
const nastaliq = Noto_Nastaliq_Urdu({ weight: "400", subsets: ["arabic"], variable: "--font-nastaliq", display: "swap", preload: false });

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Das Sitare: press-on nails. Ten stars, yours to wear.", template: "%s | Das Sitare" },
  description: "Hand-designed press-on nail sets, ready-made or made to your idea. Delivered across Pakistan.",
  applicationName: "Das Sitare",
  openGraph: { type: "website", siteName: "Das Sitare", locale: "en_PK", images: [{ url: "/og.png", width: 1200, height: 630, alt: "Das Sitare" }] },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: tokens.color.raat,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${marcellus.variable} ${figtree.variable} ${nastaliq.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
