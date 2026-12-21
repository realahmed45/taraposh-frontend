import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/store/Constellation";
import { ListingView, loadListing, type Query } from "@/components/store/ListingView";

export async function generateMetadata({ searchParams }: { searchParams: Promise<Query> }): Promise<Metadata> {
  const q = await searchParams;
  const filtered = Object.keys(q).some((k) => !k.startsWith("utm_") && k !== "fbclid");
  return {
    title: "Shop all jewellery",
    description: "Earrings, necklaces, bangles, rings and sets. Artificial jewellery delivered across Pakistan with cash on delivery.",
    alternates: { canonical: "/shop" },
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default async function Shop({ searchParams }: { searchParams: Promise<Query> }) {
  const { q, res } = await loadListing({}, await searchParams);
  if (!res.data)
    return (
      <EmptyState title="The shop is taking a moment" action={<ButtonLink href="/shop">Try again</ButtonLink>}>
        We couldn&apos;t load the collection just now.
      </EmptyState>
    );
  return <ListingView base="/shop" q={q} data={res.data} title="Everything" intro="Every piece we have, newest first." />;
}
