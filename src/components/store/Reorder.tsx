"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { call } from "@/lib/client";
import { useBag } from "./Bag";
import { QuoteLoading } from "./BagContents";
import { EmptyState } from "./Constellation";

/** Puts the pieces of an earlier order back in the bag. Prices and stock are checked again there. */
export function Reorder({ token }: { token: string }) {
  const { ready, add } = useBag();
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    if (!ready || ran.current) return;
    ran.current = true;
    call<{ items: { variantId: string; qty: number; measurements?: number[] }[] }>(`/reorder/${encodeURIComponent(token)}`)
      .then((r) => {
        add(r.items, { open: false });
        router.replace("/bag");
      })
      .catch(() => setFailed(true));
  }, [ready, token, add, router]);

  if (failed)
    return (
      <EmptyState title="This link has expired" action={<ButtonLink href="/shop">Browse the collection</ButtonLink>}>
        You can still find every piece in the shop.
      </EmptyState>
    );
  return <QuoteLoading />;
}
