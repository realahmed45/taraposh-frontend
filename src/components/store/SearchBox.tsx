"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Picture } from "@/components/Picture";
import { Dialog } from "@/components/ui/Dialog";
import { Spinner } from "@/components/ui/Button";
import { call } from "@/lib/client";
import { priceRange } from "@/lib/format";
import { track } from "@/lib/tracking";
import type { ProductCard } from "@/lib/types";

interface Suggest {
  products: ProductCard[];
  categories: { name: string; slug: string }[];
}

export function SearchBox({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Suggest | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 50);
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setRes(null);
      setBusy(false);
      return;
    }
    setBusy(true);
    const ctl = new AbortController();
    const t = setTimeout(() => {
      call<Suggest>(`/search/suggest?q=${encodeURIComponent(term)}`, { signal: ctl.signal })
        .then((r) => {
          setRes(r);
          setFailed(false);
          setBusy(false);
        })
        .catch((e: Error) => {
          if (e.name === "AbortError") return;
          setFailed(true);
          setBusy(false);
        });
    }, 180);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q]);

  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  return (
    <Dialog open={open} onClose={onClose} title="Search" side="bottom">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const term = q.trim();
          if (!term) return;
          track("Search", { searchString: term });
          go(`/search?q=${encodeURIComponent(term)}`);
        }}
      >
        <label htmlFor="site-search" className="sr-only">
          Search for jewellery
        </label>
        <div className="relative">
          <input
            id="site-search"
            ref={input}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Jhumka, choker, bangles…"
            className="block min-h-13 w-full rounded-md border border-line bg-white pl-4 pr-12 text-base focus:border-raat focus:outline-none focus:ring-2 focus:ring-raat/15"
          />
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-muted">{busy ? <Spinner /> : null}</span>
        </div>
      </form>

      <div className="mt-4 min-h-40" aria-live="polite">
        {failed && <p className="text-sm text-error">Search isn&apos;t answering right now. Check your connection and try again.</p>}
        {!failed && res && res.products.length === 0 && res.categories.length === 0 && (
          <p className="text-sm text-ink-muted">
            Nothing matches &ldquo;{q.trim()}&rdquo;. Try a shorter word, like &ldquo;earrings&rdquo; or &ldquo;set&rdquo;.
          </p>
        )}
        {res && res.categories.length > 0 && (
          <ul className="mb-3 flex flex-wrap gap-2">
            {res.categories.map((c) => (
              <li key={c.slug}>
                <Link href={`/c/${c.slug}`} onClick={onClose} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm font-medium hover:border-raat">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {res && res.products.length > 0 && (
          <ul className="divide-y divide-line">
            {res.products.map((p) => (
              <li key={p.id}>
                <Link href={`/product/${p.slug}`} onClick={onClose} className="flex min-h-16 items-center gap-3 py-2 hover:bg-chaandi/60">
                  <span className="block h-15 w-12 shrink-0 overflow-hidden rounded-sm bg-chaandi">{p.image && <Picture src={p.image.url} alt="" sizes="48px" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-1 text-[15px] font-medium">{p.title}</span>
                    <span className="tnum text-sm text-ink-muted">
                      {priceRange(p.priceMin, p.priceMax)}
                      {!p.inStock && " · Sold out"}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {!res && !busy && !failed && <p className="text-sm text-ink-muted">Type what you&apos;re looking for. Spelling doesn&apos;t have to be perfect.</p>}
      </div>
    </Dialog>
  );
}
