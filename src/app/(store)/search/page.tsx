import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/store/Constellation";
import { ListingView, loadListing, type Query } from "@/components/store/ListingView";

export const metadata: Metadata = { title: "Search", robots: { index: false, follow: true } };

export default async function Search({ searchParams }: { searchParams: Promise<Query> }) {
  const sp = await searchParams;
  const term = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim().slice(0, 80) ?? "";
  if (!term)
    return (
      <EmptyState title="What are you looking for?" action={<ButtonLink href="/shop">Browse everything</ButtonLink>}>
        Use the search button at the top, or browse the whole collection.
      </EmptyState>
    );
  const { q, res } = await loadListing({}, sp);
  if (!res.data)
    return (
      <EmptyState title="Search is taking a moment" action={<ButtonLink href={`/search?q=${encodeURIComponent(term)}`}>Try again</ButtonLink>}>
        We couldn&apos;t search just now.
      </EmptyState>
    );
  return <ListingView base="/search" q={q} data={res.data} title={`Results for “${term}”`} searchTerm={term} />;
}
