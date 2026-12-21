import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/api";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/dev", "/o/", "/review/", "/reorder/", "/checkout", "/bag", "/thank-you", "/unsubscribe", "/search"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
