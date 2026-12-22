import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListingView, loadListing, type Query } from "@/components/store/ListingView";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Query> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { res } = await loadListing({ collection: slug }, {});
  const c = res.data?.collection;
  if (!c) return { title: "Not found" };
  return { title: c.name, description: c.description || `${c.name}: a Das Sitare collection.`, alternates: { canonical: `/collections/${c.slug}` } };
}

export default async function CollectionPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { q, res } = await loadListing({ collection: slug }, await searchParams);
  if (!res.data?.collection) notFound();
  const c = res.data.collection;
  return <ListingView base={`/collections/${c.slug}`} q={q} data={res.data} title={c.name} intro={c.description} />;
}
