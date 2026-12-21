import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { apiGet } from "@/lib/api";
import { pkDate } from "@/lib/format";
import { Markdown } from "@/lib/markdown";

type Props = { params: Promise<{ slug: string }> };
interface PageData {
  slug: string;
  title: string;
  body: string;
  seoDescription?: string;
  updatedAt: string;
}

async function load(slug: string) {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  return (await apiGet<PageData>(`/pages/${slug}`, { revalidate: 120, tags: ["pages"] })).data;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).slug);
  if (!p) return { title: "Not found" };
  return { title: p.title, description: p.seoDescription || undefined, alternates: { canonical: `/p/${p.slug}` } };
}

export default async function PolicyPage({ params }: Props) {
  const p = await load((await params).slug);
  if (!p) notFound();
  return (
    <article className="container-page max-w-3xl pb-10 pt-8 lg:pt-14">
      <h1 className="text-[36px] lg:text-[56px]">{p.title}</h1>
      <p className="mb-8 mt-2 text-sm text-ink-muted">Updated {pkDate(p.updatedAt)}</p>
      <Markdown source={p.body} />
    </article>
  );
}
