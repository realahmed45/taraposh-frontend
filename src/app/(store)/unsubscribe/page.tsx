import type { Metadata } from "next";
import { Suspense } from "react";
import { Unsubscribe } from "@/components/store/Unsubscribe";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

export default function Page() {
  return (
    <Suspense>
      <Unsubscribe />
    </Suspense>
  );
}
