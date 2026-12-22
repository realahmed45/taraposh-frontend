import type { Metadata } from "next";
import { Star } from "@/components/Logo";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/store/Constellation";
import { apiGet } from "@/lib/api";
import { Markdown } from "@/lib/markdown";

export const metadata: Metadata = { title: "Questions and answers", description: "Delivery, payment, exchange and care: answers to common questions about ordering from Das Sitare.", alternates: { canonical: "/faq" } };

interface Item {
  id: string;
  question: string;
  answer: string;
  group: string;
}

export default async function Faq() {
  const { data } = await apiGet<{ items: Item[] }>("/faq", { revalidate: 120, tags: ["faq"] });
  const items = data?.items ?? [];
  if (!items.length)
    return (
      <EmptyState title="Answers are on their way" action={<ButtonLink href="/p/contact">Ask us directly</ButtonLink>}>
        We haven&apos;t written our questions and answers yet.
      </EmptyState>
    );
  const groups = [...new Set(items.map((i) => i.group || "General"))];
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((i) => ({ "@type": "Question", name: i.question, acceptedAnswer: { "@type": "Answer", text: i.answer } })),
  };
  return (
    <div className="container-page max-w-3xl pb-10 pt-8 lg:pt-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <h1 className="text-[36px] lg:text-[56px]">Questions and answers</h1>
      {groups.map((g) => (
        <section key={g} className="mt-9">
          <h2 className="mb-3 text-2xl">{g}</h2>
          <div className="space-y-2">
            {items
              .filter((i) => (i.group || "General") === g)
              .map((i) => (
                <details key={i.id} className="group rounded-md bg-white">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 text-[16px] font-medium [&::-webkit-details-marker]:hidden">
                    {i.question}
                    <Star size={12} className="shrink-0 text-sona transition-transform group-open:rotate-45" />
                  </summary>
                  <div className="px-5 pb-5 text-ink-muted">
                    <Markdown source={i.answer} />
                  </div>
                </details>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
