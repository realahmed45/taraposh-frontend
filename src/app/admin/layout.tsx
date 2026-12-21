import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import tokens from "@/styles/brand-tokens.json";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | Taraposh admin" },
  description: "Taraposh admin",
  robots: { index: false, follow: false, nocache: true },
  manifest: "/admin/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Taraposh admin", statusBarStyle: "default" },
  openGraph: null,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: tokens.color.chaandi,
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
