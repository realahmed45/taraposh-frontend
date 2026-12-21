import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { STAR_PATH } from "@/components/brand-paths";
import { Star } from "@/components/Logo";
import { BuyBox } from "@/components/store/BuyBox";
import { AddWholeLook, LookFrame } from "@/components/store/HeroLook";
import { ProductCard } from "@/components/store/ProductCard";
import { apiGet, SITE_URL } from "@/lib/api";
import { pkDate, safePath } from "@/lib/format";
import { Markdown } from "@/lib/markdown";
import type { City, Product, Site } from "@/lib/types";

export const revalidate = 30;

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return { data: null, status: 404 as number, redirect: undefined };
  return apiGet<Product>(`/products/${slug}`, { revalidate: 30, tags: ["products"] });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { data: p } = await load(slug);
  if (!p) return { title: "Not found", robots: { index: false } };
  const desc = p.seoDescription || p.description.replace(/\s+/g, " ").slice(0, 155) || `${p.title}. Artificial jewellery by Taraposh, delivered across Pakistan.`;
  return {
    title: p.seoTitle || p.title,
    description: desc,
    alternates: { canonical: `/product/${p.slug}` },
    robots: p.isDemo ? { index: false, follow: true } : undefined,
    openGraph: { title: p.title, description: desc, type: "website", url: `/product/${p.slug}`, images: p.images[0] ? [{ url: p.images[0].url, alt: p.images[0].alt || p.title }] : undefined },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const res = await load(slug);
  if (!res.data) {
    if ("redirect" in res && res.redirect) redirect(safePath(res.redirect));
    notFound();
  }
  const p = res.data;
  const [{ data: citiesRes }, { data: site }] = await Promise.all([apiGet<{ cities: City[] }>("/cities", { revalidate: 300, tags: ["cities"] }), apiGet<Site>("/site", { revalidate: 60, tags: ["site"] })]);

  const specs: [string, string][] = (
    [
      ["Material", p.material],
      ["Plating", p.plating],
      ["Stones", p.stones],
      ["Weight", p.weight],
      ["Size", p.size],
      ["In the box", p.boxContents],
    ] as [string, string][]
  ).filter(([, v]) => !!v);

  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.title,
    description: p.description.slice(0, 5000),
    image: p.images.map((i) => i.url),
    sku: p.variants[0]?.sku,
    brand: { "@type": "Brand", name: site?.business.name ?? "Taraposh" },
    category: p.categories[0]?.name,
    ...(p.rating ? { aggregateRating: { "@type": "AggregateRating", ratingValue: p.rating.average, reviewCount: p.rating.count } } : {}),
    offers: p.variants.map((v) => ({
      "@type": "Offer",
      sku: v.sku,
      price: v.price,
      priceCurrency: "PKR",
      availability: v.available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      url: `${SITE_URL}/product/${p.slug}?v=${v.id}`,
    })),
  };
  const cat = p.categories[0];

  return (
    <div className="container-page pb-6 pt-4 lg:pt-8">
      {!p.isDemo && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />}
      <nav aria-label="Breadcrumb" className="mb-4 hidden text-sm text-ink-muted md:block">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link href="/shop" className="hover:text-ink">
              Shop
            </Link>
          </li>
          {cat && (
            <>
              <li aria-hidden="true">/</li>
              <li>
                <Link href={`/c/${cat.slug}`} className="hover:text-ink">
                  {cat.name}
                </Link>
              </li>
            </>
          )}
        </ol>
      </nav>

      <Suspense fallback={<div className="aspect-[4/5] animate-pulse rounded-md bg-white lg:aspect-auto lg:h-[640px]" />}>
        <BuyBox product={p} cities={citiesRes?.cities ?? []} site={site} siteUrl={SITE_URL} />
      </Suspense>

      <section className="mt-12 grid gap-10 lg:mt-20 lg:grid-cols-[1.15fr_1fr] lg:gap-14" aria-label="Details">
        <div>
          <h2 className="text-2xl lg:text-3xl">About this piece</h2>
          {p.description && <p className="mt-3 max-w-prose whitespace-pre-line text-[17px] text-ink-muted">{p.description}</p>}
          {specs.length > 0 && (
            <dl className="mt-6 divide-y divide-line border-y border-line">
              {specs.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[110px_1fr] gap-4 py-3 text-[15px]">
                  <dt className="text-ink-muted">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        <div className="space-y-3">
          {p.care && (
            <details className="group rounded-md bg-white" open>
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-5 font-display text-xl [&::-webkit-details-marker]:hidden">
                Care
                <Star size={12} className="text-sona transition-transform group-open:rotate-45" />
              </summary>
              <p className="whitespace-pre-line px-5 pb-5 text-[15px] text-ink-muted">{p.care}</p>
            </details>
          )}
          <details className="group rounded-md bg-white">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-5 font-display text-xl [&::-webkit-details-marker]:hidden">
              Size guide
              <Star size={12} className="text-sona transition-transform group-open:rotate-45" />
            </summary>
            <div className="px-5 pb-5 text-[15px] text-ink-muted">
              {p.sizeGuide ? <Markdown source={p.sizeGuide} /> : <p>{p.size ? `This piece: ${p.size}. ` : ""}Measuring steps for rings and bangles are in our size guide.</p>}
              <Link href="/p/size-guide" className="mt-2 inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4">
                How to measure
              </Link>
            </div>
          </details>
          <details className="group rounded-md bg-white">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-5 font-display text-xl [&::-webkit-details-marker]:hidden">
              Delivery and exchange
              <Star size={12} className="text-sona transition-transform group-open:rotate-45" />
            </summary>
            <div className="space-y-2 px-5 pb-5 text-[15px] text-ink-muted">
              <p>We deliver across Pakistan by courier. After you order, we ask you to confirm it once, then we pack it.</p>
              <p>
                You have {site?.exchangeWindowDays ?? 7} days after delivery to ask for an exchange.{" "}
                <Link href="/p/exchange-and-returns" className="font-semibold text-ink underline underline-offset-4">
                  Exchange and returns
                </Link>
              </p>
            </div>
          </details>
        </div>
      </section>

      {p.looks.map((look) => (
        <section key={look.id} className="on-night -mx-4 mt-14 bg-raat text-white md:mx-0 md:rounded-md lg:mt-20" aria-label="Worn in this look">
          <div className="grid md:grid-cols-[minmax(0,360px)_1fr] md:items-center">
            <LookFrame look={look} sizes="(min-width: 768px) 360px, 100vw" className="w-full" />
            <div className="p-6 md:p-10">
              <h2 className="text-3xl">Worn together</h2>
              <p className="mt-2 max-w-md text-white/75">This piece is part of a look. Tap a point of light to see the others.</p>
              <div className="mt-6">
                <AddWholeLook look={look} />
              </div>
            </div>
          </div>
        </section>
      ))}

      {p.related.length > 0 && (
        <section className="mt-14 lg:mt-20" aria-labelledby="complete">
          <h2 id="complete" className="text-[28px] lg:text-[40px]">
            Complete the look
          </h2>
          <p className="mt-1.5 text-ink-muted">Pieces that sit well with this one.</p>
          {/* A small constellation: one star per piece, joined by the line. */}
          <svg viewBox={`0 0 ${p.related.length * 100} 24`} className="mt-5 hidden h-6 w-full md:block" preserveAspectRatio="none" aria-hidden="true">
            <polyline points={p.related.map((_, i) => `${i * 100 + 50},${i % 2 ? 7 : 17}`).join(" ")} fill="none" stroke="var(--color-sona)" strokeWidth="1" vectorEffect="non-scaling-stroke" className="draw-line" style={{ ["--len" as string]: p.related.length * 110 }} />
          </svg>
          <ul className="no-scrollbar -mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 md:mx-0 md:grid md:gap-5 md:overflow-visible md:px-0" style={{ gridTemplateColumns: `repeat(${Math.max(p.related.length, 4)}, minmax(0, 1fr))` }}>
            {p.related.map((r, i) => (
              <li key={r.id} className="relative w-[46%] shrink-0 snap-start md:w-auto">
                <svg viewBox="0 0 24 24" className="absolute left-1/2 z-10 hidden size-3.5 -translate-x-1/2 text-sona md:block" style={{ top: i % 2 ? -26 : -16 }} aria-hidden="true">
                  <path d={STAR_PATH} fill="currentColor" />
                </svg>
                <ProductCard p={r} sizes="(min-width: 768px) 25vw, 46vw" />
              </li>
            ))}
          </ul>
        </section>
      )}

      {p.reviews.length > 0 && (
        <section className="mt-14 lg:mt-20" aria-labelledby="reviews">
          <h2 id="reviews" className="text-[28px] lg:text-[40px]">
            Reviews
          </h2>
          {p.rating && (
            <p className="tnum mt-1.5 text-ink-muted">
              {p.rating.average.toFixed(1)} out of 5, from {p.rating.count} {p.rating.count === 1 ? "customer" : "customers"} who bought this piece.
            </p>
          )}
          <ul className="mt-6 grid gap-4 md:grid-cols-2">
            {p.reviews.map((r) => (
              <li key={r.id} className="rounded-md bg-white p-5">
                <p className="flex gap-0.5 text-sona" role="img" aria-label={`${r.rating} out of 5`}>
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star key={i} size={14} className={i < r.rating ? "" : "opacity-25"} />
                  ))}
                </p>
                {r.body && <p className="mt-2.5 whitespace-pre-line text-[15px]">{r.body}</p>}
                <p className="mt-2.5 text-sm text-ink-muted">
                  {r.name}
                  {r.city ? `, ${r.city}` : ""}
                  {r.createdAt ? ` · ${pkDate(r.createdAt)}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
