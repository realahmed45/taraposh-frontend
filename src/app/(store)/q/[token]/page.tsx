import type { Metadata } from "next";
import { Suspense } from "react";
import { QuoteView } from "@/components/store/QuoteView";

export const metadata: Metadata = { title: "Your custom request", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <Suspense>
      <QuoteView token={token} />
    </Suspense>
  );
}
