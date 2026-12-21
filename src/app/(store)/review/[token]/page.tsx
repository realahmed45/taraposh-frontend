import type { Metadata } from "next";
import { ReviewForm } from "@/components/store/ReviewForm";

export const metadata: Metadata = { title: "Leave a review", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ReviewForm token={token} />;
}
