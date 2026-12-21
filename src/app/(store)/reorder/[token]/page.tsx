import type { Metadata } from "next";
import { Reorder } from "@/components/store/Reorder";

export const metadata: Metadata = { title: "Order again", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <Reorder token={token} />;
}
