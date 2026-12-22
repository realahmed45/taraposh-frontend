import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import tokens from "@/styles/brand-tokens.json";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | Das Sitare admin" },
  description: "Das Sitare admin",
  robots: { index: false, follow: false, nocache: true },
  manifest: "/admin/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Das Sitare admin", statusBarStyle: "default" },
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
