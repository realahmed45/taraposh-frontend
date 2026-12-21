import type { Metadata } from "next";
import Link from "next/link";
import { Star, WordmarkUrdu } from "@/components/Logo";
import { Picture } from "@/components/Picture";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/store/Constellation";
import { AddWholeLook, LookFrame } from "@/components/store/HeroLook";
import { ProductCard } from "@/components/store/ProductCard";
import { apiGet, SITE_URL } from "@/lib/api";
import { rs } from "@/lib/format";
import type { Look, ProductCard as Card, Site } from "@/lib/types";

export const revalidate = 60;

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

interface Section {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  look?: Look | null;
  categories?: { name: string; slug: string; image: { url: string; alt?: string } | null }[];
  products?: Card[];
  occasions?: { name: string; slug: string; image: { url: string; alt?: string } | null }[];
  maxPrice?: number;
  collection?: { name: string; slug: string };
  reviews?: { id: string; name: string; city?: string; rating: number; body: string }[];
}

function Heading({ title, subtitle, href, linkLabel }: { title: string; subtitle?: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4 lg:mb-9">
      <div>
        <h2 className="text-[28px] lg:text-[40px]">{title}</h2>
        {subtitle && <p className="mt-1.5 text-ink-muted">{subtitle}</p>}
      </div>
      {href && (
        <Link href={href} className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold underline underline-offset-4 hover:text-rani">
          {linkLabel ?? "See all"}
        </Link>
      )}
    </div>
  );
}

function Hero({ look }: { look: Look | null | undefined }) {
  return (
    <section className="on-night bg-raat text-white" aria-label="This season's look">
      <div className="mx-auto grid max-w-[1440px] lg:grid-cols-[minmax(0,auto)_1fr] lg:items-stretch">
        {look?.image ? (
          <LookFrame look={look} priority sizes="(min-width: 1024px) 46vw, 100vw" className="w-full lg:h-[calc(100dvh-64px)] lg:max-h-[860px] lg:min-h-[560px] lg:w-auto" />
        ) : (
          <div className="grid aspect-[4/5] w-full place-items-center bg-white/5 lg:h-[calc(100dvh-64px)] lg:max-h-[860px] lg:w-auto">
            <p className="px-6 text-center text-sm text-white/60">The season&apos;s photograph will appear here.</p>
          </div>
        )}
        <div className="flex flex-col justify-center px-5 pb-12 pt-9 md:px-10 lg:px-16 lg:py-16">
          <WordmarkUrdu height={48} className="text-sona" />
          <h1 className="mt-5 text-[44px] leading-[1.04] sm:text-6xl lg:text-[76px]">
            Dressed
            <br />
            in stars
          </h1>
          <p className="mt-5 max-w-md text-[17px] text-white/75">
            Every piece is a star. Put a few together and you have a constellation of your own.
            {look?.points.length ? " Tap a point of light to see the piece." : ""}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {look && <AddWholeLook look={look} />}
            <ButtonLink href="/shop" variant="ghost" size="lg" className="!text-white underline underline-offset-4 hover:!bg-white/10">
              Shop everything
            </ButtonLink>
          </div>
          {look?.isDemo && <p className="mt-6 text-xs text-white/50">Demo look with placeholder photographs.</p>}
        </div>
      </div>
    </section>
  );
}

function Tile({ href, name, image }: { href: string; name: string; image: { url: string; alt?: string } | null }) {
  return (
    <Link href={href} className="group relative block overflow-hidden rounded-md bg-white">
      <div className="aspect-[4/5]">
        {image ? (
          <Picture src={image.url} alt="" sizes="(min-width: 1024px) 16vw, 45vw" className="transition-transform duration-700 ease-out group-hover:scale-[1.04]" />
        ) : (
          <div className="flex size-full items-start justify-end p-3 text-sona" aria-hidden="true">
            <Star size={14} />
          </div>
        )}
      </div>
      <span className={image ? "absolute inset-x-0 bottom-0 bg-gradient-to-t from-raat/80 to-transparent px-3 pb-3 pt-10 font-display text-xl text-white" : "absolute inset-x-0 bottom-0 px-3 pb-3 font-display text-xl text-ink"}>{name}</span>
    </Link>
  );
}

function Products({ products }: { products: Card[] }) {
  return (
    <ul className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:gap-x-5 md:gap-y-10 md:overflow-visible md:px-0">
      {products.map((p) => (
        <li key={p.id} className="w-[46%] shrink-0 snap-start sm:w-[31%] md:w-auto">
          <ProductCard p={p} sizes="(min-width: 768px) 25vw, 46vw" />
        </li>
      ))}
    </ul>
  );
}

export default async function Home() {
  const [{ data: home }, { data: site }] = await Promise.all([apiGet<{ sections: Section[] }>("/home", { revalidate: 60, tags: ["home"] }), apiGet<Site>("/site", { revalidate: 60, tags: ["site"] })]);

  if (!home) {
    return (
      <EmptyState title="The shop is taking a moment" action={<ButtonLink href="/">Try again</ButtonLink>}>
        We couldn&apos;t load the collection just now. Please try again shortly.
      </EmptyState>
    );
  }

  const orgLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: site?.business.name ?? "Taraposh",
    url: SITE_URL,
    logo: `${SITE_URL}/icons/icon-512.png`,
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgLd).replace(/</g, "\\u003c") }} />
      {home.sections.map((s) => {
        switch (s.type) {
          case "hero_look":
            return <Hero key={s.id} look={s.look} />;
          case "categories":
            return s.categories?.length ? (
              <section key={s.id} className="container-page pt-14 lg:pt-24">
                <Heading title={s.title || "Shop by category"} subtitle={s.subtitle} />
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4">
                  {s.categories.map((c) => (
                    <li key={c.slug}>
                      <Tile href={`/c/${c.slug}`} name={c.name} image={c.image} />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null;
          case "new_arrivals":
          case "collection":
          case "price_collection":
            return s.products?.length ? (
              <section key={s.id} className="container-page pt-14 lg:pt-24">
                <Heading
                  title={s.title || (s.type === "price_collection" ? `Under ${rs(s.maxPrice ?? 1500)}` : s.collection?.name || "New arrivals")}
                  subtitle={s.subtitle}
                  href={s.type === "price_collection" ? `/shop?max=${s.maxPrice ?? 1500}&sort=price_asc` : s.type === "collection" && s.collection ? `/collections/${s.collection.slug}` : "/shop?sort=new"}
                />
                <Products products={s.products} />
              </section>
            ) : null;
          case "occasions":
            return s.occasions?.length ? (
              <section key={s.id} className="on-night mt-14 bg-raat py-14 text-white lg:mt-24 lg:py-20">
                <div className="container-page">
                  <h2 className="text-[28px] lg:text-[40px]">{s.title || "Dressed for the day"}</h2>
                  {s.subtitle && <p className="mt-1.5 text-white/70">{s.subtitle}</p>}
                  <ul className="mt-7 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-5 lg:gap-x-6">
                    {s.occasions.map((o) => (
                      <li key={o.slug} className="border-t border-white/15 last:border-b sm:[&:nth-last-child(2)]:border-b lg:border-b">
                        <Link href={`/shop?occasion=${o.slug}`} className="group flex min-h-16 items-center justify-between gap-3 py-3 lg:min-h-28 lg:flex-col lg:items-start lg:justify-between lg:py-5">
                          <span className="font-display text-2xl lg:text-[28px]">{o.name}</span>
                          <span className="flex items-center gap-2 text-sm text-white/60 transition-colors group-hover:text-sona">
                            <span className="hidden lg:inline">See pieces</span>
                            <Star size={12} className="text-sona" />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            ) : null;
          case "brand_story":
            return (
              <section key={s.id} className="container-page pt-16 lg:pt-28">
                <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-20">
                  <div className="flex items-center gap-5 lg:justify-end">
                    <WordmarkUrdu height={84} className="text-raat" />
                  </div>
                  <div>
                    <h2 className="text-[32px] lg:text-5xl">{s.title || "Dressed in stars"}</h2>
                    <p className="mt-4 max-w-xl text-[17px] text-ink-muted">
                      <span lang="ur" className="!leading-none text-ink">
                        تاراپوش
                      </span>{" "}
                      means dressed in stars. We make artificial jewellery for the days you want a little light on you: an ordinary Tuesday, Eid morning, a cousin&apos;s mehndi.
                    </p>
                    <p className="mt-3 max-w-xl text-[17px] text-ink-muted">Each piece is photographed as it is and described plainly, so what arrives is what you saw.</p>
                    <Link href="/p/about" className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 hover:text-rani">
                      Our story
                    </Link>
                  </div>
                </div>
              </section>
            );
          case "promises":
            return (
              <section key={s.id} className="container-page pt-16 lg:pt-28" aria-label="Delivery and exchange">
                <ul className="grid gap-px overflow-hidden rounded-md bg-line sm:grid-cols-3">
                  {[
                    { t: "Cash on delivery", d: "Pay when your parcel arrives, anywhere in Pakistan.", href: "/p/delivery" },
                    {
                      t: site?.delivery.freeDeliveryThreshold ? `Free delivery over ${rs(site.delivery.freeDeliveryThreshold)}` : "Delivered to your door",
                      d: `Usually ${site?.delivery.defaultEtaMinDays ?? 2} to ${site?.delivery.defaultEtaMaxDays ?? 5} working days after you confirm.`,
                      href: "/p/delivery",
                    },
                    { t: `${site?.exchangeWindowDays ?? 7}-day exchange`, d: "If something isn't right, tell us and we'll sort it out.", href: "/p/exchange-and-returns" },
                  ].map((p) => (
                    <li key={p.t} className="bg-white">
                      <Link href={p.href} className="block h-full p-6 hover:bg-chaandi/50 lg:p-8">
                        <Star size={14} className="text-sona" />
                        <h3 className="mt-3 text-xl">{p.t}</h3>
                        <p className="mt-1.5 text-[15px] text-ink-muted">{p.d}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          case "reviews":
            return s.reviews?.length ? (
              <section key={s.id} className="container-page pt-16 lg:pt-28">
                <Heading title={s.title || "What customers say"} subtitle={s.subtitle} />
                <ul className="grid gap-4 md:grid-cols-3">
                  {s.reviews.map((r) => (
                    <li key={r.id} className="rounded-md bg-white p-6">
                      <p className="flex gap-0.5 text-sona" role="img" aria-label={`${r.rating} out of 5`}>
                        {Array.from({ length: 5 }, (_, i) => (
                          <Star key={i} size={14} className={i < r.rating ? "" : "opacity-25"} />
                        ))}
                      </p>
                      {r.body && <p className="mt-3 text-[15px]">{r.body}</p>}
                      <p className="mt-3 text-sm text-ink-muted">
                        {r.name}
                        {r.city ? `, ${r.city}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null;
          default:
            return null;
        }
      })}
    </>
  );
}
