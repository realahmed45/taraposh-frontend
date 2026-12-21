"use client";

import { useRouter } from "next/navigation";
import { Dialog } from "@/components/ui/Dialog";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Field";
import { useBag } from "./Bag";
import { BagLines, FreeDelivery, QuoteLoading, Totals } from "./BagContents";
import { EmptyState } from "./Constellation";

export function BagDrawer() {
  const { open, setOpen, items, quote, quoting, quoteError, count, refresh } = useBag();
  const router = useRouter();
  const close = () => setOpen(false);
  const empty = items.length === 0;

  return (
    <Dialog
      open={open}
      onClose={close}
      side="right"
      title={count ? `Your bag (${count})` : "Your bag"}
      footer={
        !empty && quote ? (
          <div className="space-y-3">
            <Totals quote={quote} quoting={quoting} />
            <Button
              full
              size="lg"
              disabled={quote.hasProblems || quoting}
              onClick={() => {
                close();
                router.push("/checkout");
              }}
            >
              Checkout
            </Button>
            <ButtonLink href="/bag" variant="ghost" full size="sm">
              View bag
            </ButtonLink>
          </div>
        ) : undefined
      }
    >
      {empty ? (
        <EmptyState title="Your bag is waiting for its first star" action={<Button onClick={() => { close(); router.push("/shop"); }}>Browse the collection</Button>}>
          Pieces you add will gather here.
        </EmptyState>
      ) : quoteError && !quote ? (
        <Notice tone="error" title="We couldn't check your bag">
          <p>{quoteError}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={refresh}>
            Try again
          </Button>
        </Notice>
      ) : !quote ? (
        <QuoteLoading />
      ) : (
        <div className="space-y-3">
          <FreeDelivery quote={quote} />
          {quote.hasProblems && <Notice tone="warning" title="Something in your bag has changed">Fix the highlighted piece to continue.</Notice>}
          <BagLines quote={quote} onClose={close} />
        </div>
      )}
    </Dialog>
  );
}
