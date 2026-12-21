import Link from "next/link";
import { Picture } from "@/components/Picture";
import { priceRange } from "@/lib/format";
import type { ProductCard as Card } from "@/lib/types";

export function Placeholder({ label }: { label: string }) {
  return (
    <div className="grid size-full place-items-center bg-chaandi p-3 text-center text-xs text-ink-muted">
      <span>{label}</span>
    </div>
  );
}

export function ProductCard({ p, priority, sizes }: { p: Card; priority?: boolean; sizes?: string }) {
  return (
    <Link href={`/product/${p.slug}`} className="group block rounded-md focus-visible:outline-offset-4" prefetch={false}>
      <div className="relative aspect-[4/5] overflow-hidden rounded-md bg-white">
        {p.image ? (
          <>
            <Picture src={p.image.url} alt={p.image.alt || p.title} width={p.image.width} height={p.image.height} priority={priority} sizes={sizes} className={p.image2 ? "transition-opacity duration-500 group-hover:opacity-0" : "transition-transform duration-700 ease-out group-hover:scale-[1.03]"} />
            {p.image2 && (
              <div className="absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100" aria-hidden="true">
                <Picture src={p.image2.url} alt="" sizes={sizes} />
              </div>
            )}
          </>
        ) : (
          <Placeholder label="Photo coming soon" />
        )}
        {!p.inStock && <span className="absolute left-2 top-2 rounded-sm bg-raat/90 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-white">Sold out</span>}
        {p.isDemo && <span className="absolute right-2 top-2 rounded-sm bg-white/90 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Demo</span>}
      </div>
      <div className="px-0.5 pb-1 pt-3">
        <h3 className="line-clamp-2 font-sans text-[15px] font-medium leading-snug text-ink">{p.title}</h3>
        <p className="tnum mt-1 text-[15px] text-ink-muted">{priceRange(p.priceMin, p.priceMax)}</p>
      </div>
    </Link>
  );
}

export function ProductGrid({ products, eagerCount = 0 }: { products: Card[]; eagerCount?: number }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-y-10">
      {products.map((p, i) => (
        <li key={p.id}>
          <ProductCard p={p} priority={i < eagerCount} />
        </li>
      ))}
    </ul>
  );
}
