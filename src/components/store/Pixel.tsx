"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { captureAttribution } from "@/lib/tracking";

/** Meta Pixel (only when an ID is set) and campaign capture. */
export function Pixel({ pixelId }: { pixelId: string }) {
  const pathname = usePathname();
  const loaded = useRef(false);

  useEffect(() => {
    captureAttribution();
  }, []);

  useEffect(() => {
    if (!/^\d{5,20}$/.test(pixelId)) return;
    if (!loaded.current) {
      loaded.current = true;
      type Q = ((...a: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue: unknown[][]; loaded?: boolean; version?: string; push?: unknown };
      const w = window as unknown as { fbq?: Q; _fbq?: Q };
      if (!w.fbq) {
        const n = function (...args: unknown[]) {
          if (n.callMethod) n.callMethod(...args);
          else n.queue.push(args);
        } as Q;
        n.queue = [];
        n.loaded = true;
        n.version = "2.0";
        n.push = n;
        w.fbq = n;
        w._fbq = n;
        const s = document.createElement("script");
        s.async = true;
        s.src = "https://connect.facebook.net/en_US/fbevents.js";
        document.head.appendChild(s);
      }
      w.fbq?.("init", pixelId);
    }
    window.fbq?.("track", "PageView");
  }, [pathname, pixelId]);

  return null;
}
