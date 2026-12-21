import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { followRedirect, ListingView, loadListing, type Query } from "@/components/store/ListingView";
import { SITE_URL } from "@/lib/api";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Query> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const sp = await searchParams;
  const { res } = await loadListing({ category: slug }, {});
  const c = res.data?.category;
  if (!c) return { title: "Not found" };
  const filtered = Object.keys(sp).some((k) => !k.startsWith("utm_") && k !== "fbclid");
  return {
    title: c.seoTitle || c.name,
    description: c.seoDescription || c.description || `${c.name} by Taraposh. Artificial jewellery delivered across Pakistan with cash on delivery.`,
    alternates: { canonical: `/c/${c.slug}` },
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default async function Category({ params, searchParams }: Props) {
  const { slug } = await params;
  const { q, res } = await loadListing({ category: slug }, await searchParams);
  if (!res.data?.category) {
    await followRedirect(`/c/${slug}`);
    notFound();
  }
  const c = res.data.category;
  const crumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Shop", item: `${SITE_URL}/shop` },
      { "@type": "ListItem", position: 2, name: c.name, item: `${SITE_URL}/c/${c.slug}` },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs).replace(/</g, "\\u003c") }} />
      <ListingView base={`/c/${c.slug}`} q={q} data={res.data} title={c.name} intro={c.description} />
    </>
  );
}
