import type { Metadata } from "next";
import { OrderActions } from "@/components/store/OrderActions";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <OrderActions token={token} />;
}
