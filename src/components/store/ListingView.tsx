import Link from "next/link";
import { redirect } from "next/navigation";
import { Star } from "@/components/Logo";
import { ButtonLink } from "@/components/ui/Button";
import { apiGet } from "@/lib/api";
import { cx, rs, safePath } from "@/lib/format";
import type { Listing } from "@/lib/types";
import { EmptyState, Unfinished } from "./Constellation";
import { ProductCard } from "./ProductCard";
import { SearchTracker } from "./SearchTracker";

export type Query = Record<string, string | string[] | undefined>;

const SORTS = [
  { v: "new", label: "Newest" },
  { v: "price_asc", label: "Price: low to high" },
  { v: "price_desc", label: "Price: high to low" },
];

function clean(q: Query) {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(q)) {
    const s = Array.isArray(v) ? v[0] : v;
    if (!s || !/^[a-z0-9_-]{1,40}$/.test(k)) continue;
    if (k.startsWith("utm_") || k === "fbclid" || k === "gclid") continue;
    out[k] = s.slice(0, 200);
  }
  return out;
}

export async function loadListing(fixed: { category?: string; collection?: string }, query: Query) {
  const q = clean(query);
  const sp = new URLSearchParams({ ...q, ...(fixed.category ? { category: fixed.category } : {}), ...(fixed.collection ? { collection: fixed.collection } : {}), perPage: "24" });
  return { q, res: await apiGet<Listing>(`/products?${sp}`, { revalidate: 60, tags: ["products"] }) };
}

/** If a category was renamed, send the visitor (and search engines) to the new address. */
export async function followRedirect(path: string) {
  const { data } = await apiGet<{ to: string | null }>(`/redirects/resolve?path=${encodeURIComponent(path)}`, { revalidate: 60 });
  if (data?.to) redirect(safePath(data.to));
}

const Group = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <div className="border-t border-line py-4 first:border-t-0 first:pt-0">
    <h3 className="mb-2 font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">{name}</h3>
    {children}
  </div>
);

export function ListingView({ base, q, data, title, intro, searchTerm }: { base: string; q: Record<string, string>; data: Listing; title: string; intro?: string; searchTerm?: string }) {
  const href = (patch: Record<string, string | null>) => {
    const next: Record<string, string> = { ...q };
    delete next.page;
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") delete next[k];
      else next[k] = v;
    }
    const s = new URLSearchParams(next).toString();
    return s ? `${base}?${s}` : base;
  };
  const selected = (key: string) => (q[key] ? q[key].split(",") : []);
  const toggle = (key: string, slug: string) => {
    const cur = selected(key);
    const next = cur.includes(slug) ? cur.filter((s) => s !== slug) : [...cur, slug];
    return href({ [key]: next.join(",") || null });
  };

  const { min: pmin, max: pmax } = data.priceRange;
  const steps = [1000, 2500, 5000].filter((s) => s > pmin && s < pmax);
  const bands: { label: string; min?: number; max?: number }[] = [];
  steps.forEach((s, i) => bands.push(i === 0 ? { label: `Under ${rs(s)}`, max: s } : { label: `${rs(steps[i - 1])} to ${rs(s)}`, min: steps[i - 1], max: s }));
  if (steps.length) bands.push({ label: `Over ${rs(steps[steps.length - 1])}`, min: steps[steps.length - 1] });

  const activeChips: { label: string; href: string }[] = [];
  for (const f of data.facets) for (const s of selected(f.key)) activeChips.push({ label: f.options.find((o) => o.slug === s)?.name ?? s, href: toggle(f.key, s) });
  if (q.min || q.max) activeChips.push({ label: q.min && q.max ? `${rs(+q.min)} to ${rs(+q.max)}` : q.max ? `Under ${rs(+q.max)}` : `Over ${rs(+q.min)}`, href: href({ min: null, max: null }) });
  if (q.availability === "in_stock") activeChips.push({ label: "In stock", href: href({ availability: null }) });
  const clearAll = searchTerm ? `${base}?q=${encodeURIComponent(searchTerm)}` : base;
  const sort = q.sort ?? (searchTerm ? "relevance" : "new");

  const check = (on: boolean) => (
    <span aria-hidden="true" className={cx("grid size-5 shrink-0 place-items-center rounded-sm border", on ? "border-raat bg-raat text-white" : "border-raat/35 bg-white")}>
      {on && (
        <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m2 6 3 3 5-6" />
        </svg>
      )}
    </span>
  );

  const filters = (
    <>
      <Group name="Sort by">
        <ul>
          {(searchTerm ? [{ v: "relevance", label: "Best match" }, ...SORTS] : SORTS).map((s) => (
            <li key={s.v}>
              <Link href={href({ sort: s.v === (searchTerm ? "relevance" : "new") ? null : s.v })} rel="nofollow" scroll={false} aria-current={sort === s.v ? "true" : undefined} className={cx("flex min-h-11 items-center gap-2.5 text-[15px]", sort === s.v ? "font-semibold" : "text-ink-muted hover:text-ink")}>
                <span aria-hidden="true" className={cx("size-2 rounded-full", sort === s.v ? "bg-sona" : "bg-transparent")} />
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      </Group>
      {bands.length > 0 && (
        <Group name="Price">
          <ul>
            {bands.map((b) => {
              const on = (q.min ?? "") === String(b.min ?? "") && (q.max ?? "") === String(b.max ?? "");
              return (
                <li key={b.label}>
                  <Link href={on ? href({ min: null, max: null }) : href({ min: b.min ? String(b.min) : null, max: b.max ? String(b.max) : null })} rel="nofollow" scroll={false} role="checkbox" aria-checked={on} className="tnum flex min-h-11 items-center gap-2.5 text-[15px]">
                    {check(on)}
                    {b.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Group>
      )}
      {data.facets
        .filter((f) => f.options.length > 0)
        .map((f) => (
          <Group key={f.key} name={f.name}>
            <ul className={f.options.some((o) => o.swatch) ? "flex flex-wrap gap-2" : ""}>
              {f.options.map((o) => {
                const on = selected(f.key).includes(o.slug);
                return o.swatch ? (
                  <li key={o.slug}>
                    <Link href={toggle(f.key, o.slug)} rel="nofollow" scroll={false} role="checkbox" aria-checked={on} className={cx("flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm", on ? "border-raat bg-raat text-white" : "border-line bg-white hover:border-raat")}>
                      <span aria-hidden="true" className="size-4 rounded-full border border-raat/20" style={{ background: o.swatch }} />
                      {o.name}
                    </Link>
                  </li>
                ) : (
                  <li key={o.slug}>
                    <Link href={toggle(f.key, o.slug)} rel="nofollow" scroll={false} role="checkbox" aria-checked={on} className="flex min-h-11 items-center gap-2.5 text-[15px]">
                      {check(on)}
                      <span>{o.name}</span>
                      <span className="tnum text-sm text-ink-muted">{o.count}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Group>
        ))}
      <Group name="Availability">
        <Link href={href({ availability: q.availability === "in_stock" ? null : "in_stock" })} rel="nofollow" scroll={false} role="checkbox" aria-checked={q.availability === "in_stock"} className="flex min-h-11 items-center gap-2.5 text-[15px]">
          {check(q.availability === "in_stock")}
          In stock only
        </Link>
      </Group>
    </>
  );

  const showEditorial = data.page === 1 && data.products.length >= 6 && !searchTerm;

  return (
    <div className="container-page pb-10 pt-7 lg:pt-12">
      {searchTerm && <SearchTracker term={searchTerm} />}
      <header className="mb-6 lg:mb-10">
        <h1 className="text-[34px] lg:text-[56px]">{title}</h1>
        {intro && <p className="mt-2 max-w-2xl text-ink-muted">{intro}</p>}
        <p className="tnum mt-2 text-sm text-ink-muted" role="status">
          {data.total} {data.total === 1 ? "piece" : "pieces"}
        </p>
      </header>

      <div className="lg:grid lg:grid-cols-[230px_1fr] lg:gap-12">
        <aside aria-label="Filters">
          <details className="group mb-4 rounded-md border border-line bg-white lg:hidden">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
              <span>Filter and sort{activeChips.length ? ` (${activeChips.length})` : ""}</span>
              <svg viewBox="0 0 20 20" className="size-5 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="m5 8 5 5 5-5" />
              </svg>
            </summary>
            <div className="border-t border-line px-4 py-4">{filters}</div>
          </details>
          <div className="sticky top-24 hidden max-h-[calc(100dvh-7rem)] overflow-y-auto pr-2 lg:block">{filters}</div>
        </aside>

        <div>
          {activeChips.length > 0 && (
            <ul className="mb-5 flex flex-wrap items-center gap-2" aria-label="Active filters">
              {activeChips.map((c) => (
                <li key={c.label}>
                  <Link href={c.href} rel="nofollow" scroll={false} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-raat px-4 text-sm text-white" aria-label={`Remove filter: ${c.label}`}>
                    {c.label}
                    <span aria-hidden="true">×</span>
                  </Link>
                </li>
              ))}
              <li>
                <Link href={clearAll} rel="nofollow" scroll={false} className="inline-flex min-h-11 items-center px-2 text-sm underline underline-offset-4">
                  Clear all
                </Link>
              </li>
            </ul>
          )}

          {data.products.length === 0 ? (
            <EmptyState title={searchTerm ? `Nothing found for “${searchTerm}”` : "No pieces match these filters"} action={<ButtonLink href={activeChips.length ? clearAll : "/shop"}>{activeChips.length ? "Clear filters" : "See everything"}</ButtonLink>}>
              {searchTerm ? "Try a shorter word, such as earrings, set or bangles." : "Try removing a filter or two."}
            </EmptyState>
          ) : (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-3 lg:gap-y-10">
              {data.products.map((p, i) => (
                <FragmentWithEditorial key={p.id} show={showEditorial && i === 4}>
                  <li>
                    <ProductCard p={p} priority={i < 2} sizes="(min-width: 1024px) 26vw, (min-width: 768px) 33vw, 50vw" />
                  </li>
                </FragmentWithEditorial>
              ))}
            </ul>
          )}

          {data.pages > 1 && (
            <nav aria-label="Pages" className="mt-12 flex items-center justify-center gap-4">
              {data.page > 1 ? (
                <ButtonLink href={hrefPage(base, q, data.page - 1)} variant="secondary">
                  Previous
                </ButtonLink>
              ) : (
                <span />
              )}
              <span className="tnum text-sm text-ink-muted">
                Page {data.page} of {data.pages}
              </span>
              {data.page < data.pages ? (
                <ButtonLink href={hrefPage(base, q, data.page + 1)} variant="secondary">
                  Next
                </ButtonLink>
              ) : (
                <span />
              )}
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}

function hrefPage(base: string, q: Record<string, string>, page: number) {
  const next = { ...q };
  if (page <= 1) delete next.page;
  else next.page = String(page);
  const s = new URLSearchParams(next).toString();
  return s ? `${base}?${s}` : base;
}

/** One large editorial tile breaks the grid; prices and filters around it stay predictable. */
function FragmentWithEditorial({ show, children }: { show: boolean; children: React.ReactNode }) {
  if (!show) return <>{children}</>;
  return (
    <>
      <li className="on-night col-span-2 flex min-h-64 flex-col justify-between rounded-md bg-raat p-6 text-white md:p-9">
        <Unfinished night className="h-16 w-36" />
        <div>
          <p className="font-display text-[28px] leading-tight md:text-4xl">One piece is a star. Three are a constellation.</p>
          <Link href="/#main" className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-white underline underline-offset-4 hover:text-sona">
            <Star size={12} className="text-sona" /> See this season&apos;s look
          </Link>
        </div>
      </li>
      {children}
    </>
  );
}
