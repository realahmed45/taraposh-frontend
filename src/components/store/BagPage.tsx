"use client";

import { Button, ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Field";
import { useBag } from "./Bag";
import { BagLines, CouponBox, FreeDelivery, QuoteLoading, Totals } from "./BagContents";
import { EmptyState } from "./Constellation";

export function BagPage() {
  const { items, quote, quoting, quoteError, ready, refresh } = useBag();

  if (!ready) return <QuoteLoading />;
  if (!items.length)
    return (
      <EmptyState title="Your bag is waiting for its first star" action={<ButtonLink href="/shop">Browse the collection</ButtonLink>}>
        Pieces you add will gather here.
      </EmptyState>
    );

  return (
    <div className="container-page pb-10 pt-7 lg:pt-12">
      <h1 className="text-[34px] lg:text-[56px]">Your bag</h1>
      {quoteError && !quote ? (
        <Notice tone="error" title="We couldn't check your bag" className="mt-6 max-w-xl">
          <p>{quoteError}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={refresh}>
            Try again
          </Button>
        </Notice>
      ) : !quote ? (
        <QuoteLoading />
      ) : (
        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px] lg:gap-14">
          <div>
            {quote.hasProblems && (
              <Notice tone="warning" title="Something in your bag has changed" className="mb-3">
                Fix the highlighted piece to continue.
              </Notice>
            )}
            <div className="rounded-md bg-white px-4 lg:px-6">
              <BagLines quote={quote} />
            </div>
          </div>
          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start" aria-label="Summary">
            <FreeDelivery quote={quote} />
            <div className="space-y-4 rounded-md bg-white p-5">
              <CouponBox />
              <Totals quote={quote} quoting={quoting} />
              {quote.hasProblems || quoting ? (
                <Button full size="lg" disabled>
                  Checkout
                </Button>
              ) : (
                <ButtonLink href="/checkout" full size="lg">
                  Checkout
                </ButtonLink>
              )}
              <p className="text-center text-sm text-ink-muted">Cash on delivery available. No account needed.</p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
