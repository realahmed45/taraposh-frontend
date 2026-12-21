import type { Metadata } from "next";
import { Suspense } from "react";
import { ThankYou } from "@/components/store/ThankYou";

export const metadata: Metadata = { title: "Thank you", robots: { index: false } };

export default function Page() {
  return (
    <Suspense>
      <ThankYou />
    </Suspense>
  );
}
