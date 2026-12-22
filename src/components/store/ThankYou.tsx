"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { rs } from "@/lib/format";
import { trackPurchaseOnce } from "@/lib/tracking";
import type { PlacedOrder } from "./Checkout";
import { EmptyState, StarLine } from "./Constellation";

export function ThankYou() {
  const token = useSearchParams().get("o") ?? "";
  const [order, setOrder] = useState<PlacedOrder | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const o = JSON.parse(sessionStorage.getItem("ds_last_order") ?? "null") as PlacedOrder | null;
      if (o && (!token || o.orderToken === token)) {
        setOrder(o);
        // Sent once per order, however many times this page is refreshed.
        trackPurchaseOnce(o.purchaseEventId, o.total, o.items.map((i) => i.variantId));
      }
    } catch {
      /* ignore */
    }
    setLoaded(true);
  }, [token]);

  if (!loaded) return <div className="min-h-[50dvh]" />;
  const link = token || order?.orderToken;
  if (!order && !link)
    return (
      <EmptyState title="Looking for your order?" action={<ButtonLink href="/track">Track my order</ButtonLink>}>
        Use your order number and mobile number.
      </EmptyState>
    );

  const cod = !order || order.paymentMethod === "cod";
  // Longest making time among made-to-order pieces. 0 = everything ships from stock.
  const making = Math.max(0, ...(order?.items ?? []).map((i) => (i.madeToOrder ? (i.makingDays ?? 0) : 0)));
  return (
    <div className="container-page max-w-2xl pb-10 pt-6 lg:pt-12">
      <div className="on-night rounded-md bg-raat px-5 py-8 text-white md:px-10 md:py-10">
        <p className="text-sm text-white/65">Shukriya!</p>
        <h1 className="mt-1 text-[32px] md:text-5xl">{cod ? "One last step: confirm your order" : "Your order is saved"}</h1>
        {order && (
          <p className="tnum mt-3 text-white/80">
            Order <span className="select-all font-semibold text-white">{order.orderNumber}</span> · {rs(order.total)}
          </p>
        )}
        <div className="mt-7">
          <StarLine stages={["Received", "Confirmed", "Packed", "On its way", "Delivered"]} current={0} />
        </div>
      </div>

      <div className="mt-5 rounded-md bg-white p-5 md:p-7">
        {cod ? (
          <>
            <h2 className="text-2xl">Please confirm so we can pack it</h2>
            <p className="mt-2 text-ink-muted">We pack an order only after you confirm it. It takes one tap. We&apos;ve also sent this link to you in a message.</p>
          </>
        ) : (
          <>
            <h2 className="text-2xl">Send your payment to complete the order</h2>
            <p className="mt-2 text-ink-muted">You&apos;ll see our account details on the next page. After paying, share the transaction ID and a screenshot there.</p>
          </>
        )}
        {link && (
          <ButtonLink href={`/o/${link}`} size="lg" full className="mt-5">
            {cod ? "Confirm my order" : "See payment details"}
          </ButtonLink>
        )}
        <ol className="mt-6 space-y-2 border-t border-line pt-5 text-[15px] text-ink-muted">
          <li>1. {cod ? "You confirm the order." : "You pay and share the details; we check them."}</li>
          <li>2. {making ? `We make your order (ready to ship in ${making} ${making === 1 ? "day" : "days"}), pack it` : "We pack it"} and hand it to the courier. You get the tracking number.</li>
          <li>3. {cod ? "You pay the rider in cash when it arrives." : "It arrives at your door."}</li>
        </ol>
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <ButtonLink href="/track" variant="secondary">
          Track my order
        </ButtonLink>
        <ButtonLink href="/shop" variant="ghost">
          Keep browsing
        </ButtonLink>
      </div>
    </div>
  );
}
