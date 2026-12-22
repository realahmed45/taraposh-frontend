import type { MetadataRoute } from "next";
import { apiGet, SITE_URL } from "@/lib/api";

export const revalidate = 3600;

interface Data {
  products: { slug: string; updatedAt: string }[];
  categories: { slug: string; updatedAt: string }[];
  pages: { slug: string; updatedAt: string }[];
  collections: { slug: string; updatedAt: string }[];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { data } = await apiGet<Data>("/sitemap-data", { revalidate: 3600 });
  const u = (p: string, d?: string, priority = 0.6): MetadataRoute.Sitemap[number] => ({ url: `${SITE_URL}${p}`, lastModified: d ? new Date(d) : undefined, priority });
  return [
    u("/", undefined, 1),
    u("/shop", undefined, 0.9),
    u("/design-your-own", undefined, 0.8),
    u("/faq", undefined, 0.4),
    ...(data?.categories ?? []).map((c) => u(`/c/${c.slug}`, c.updatedAt, 0.8)),
    ...(data?.collections ?? []).map((c) => u(`/collections/${c.slug}`, c.updatedAt, 0.7)),
    ...(data?.products ?? []).filter((p) => !p.slug.startsWith("demo-")).map((p) => u(`/product/${p.slug}`, p.updatedAt, 0.7)),
    ...(data?.pages ?? []).map((p) => u(`/p/${p.slug}`, p.updatedAt, 0.3)),
  ];
}
