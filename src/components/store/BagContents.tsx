"use client";

import Link from "next/link";
import { useState } from "react";
import { STAR_PATH } from "@/components/brand-paths";
import { Picture } from "@/components/Picture";
import { Button, Spinner } from "@/components/ui/Button";
import { call, errorMessage } from "@/lib/client";
import { cx, rs } from "@/lib/format";
import { formatHands, isMeasurements } from "@/lib/measurements";
import type { Quote, QuoteLine } from "@/lib/types";
import { useBag } from "./Bag";

const PROBLEM: Record<string, (l: QuoteLine) => string> = {
  sold_out: () => "Sold out since you added it. Remove it to continue.",
  not_enough: (l) => `Only ${l.available} left. Lower the quantity to continue.`,
  unavailable: () => "No longer available. Remove it to continue.",
  slots_full: (l) => (l.available > 0 ? `Only ${l.available} making slot${l.available === 1 ? "" : "s"} left today. Lower the quantity, or order the rest tomorrow.` : "Today's making slots are taken. Remove it and order tomorrow."),
  measurements_missing: () => "This size needs your measurements. Remove it and add it again from its page.",
  measurements_unwanted: () => "This size no longer takes measurements. Remove it and add it again from its page.",
};

/** What stops a bag line, in words. Shared by the bag and the checkout summary. */
export const lineProblem = (l: QuoteLine) => (l.problem ? (PROBLEM[l.problem]?.(l) ?? "No longer available. Remove it to continue.") : null);

/** Made-to-order time and the customer's measurements, under a line's title. */
export function LineNotes({ l }: { l: QuoteLine }) {
  const hands = isMeasurements(l.measurements) ? formatHands(l.measurements) : null;
  if (!hands && !(l.madeToOrder && l.makingDays)) return null;
  return (
    <span className="block text-sm text-ink-muted">
      {l.madeToOrder && !!l.makingDays && <span className="block">Made to order. Ready to ship in {l.makingDays} {l.makingDays === 1 ? "day" : "days"}.</span>}
      {hands && (
        <span className="tnum block">
          Your measurements: left {hands.left}, right {hands.right}
        </span>
      )}
    </span>
  );
}

function Line({ l, onClose, joined }: { l: QuoteLine; onClose?: () => void; joined: "none" | "first" | "middle" | "last" }) {
  const { setQty, remove } = useBag();
  const max = Math.min(20, Math.max(l.available, 1));
  return (
    <li className="relative flex gap-3 py-4">
      {joined !== "none" && (
        <span aria-hidden="true" className="absolute -left-0.5 top-0 flex h-full w-4 flex-col items-center">
          <span className={cx("w-px flex-1", joined === "first" ? "bg-transparent" : "bg-sona/70")} />
          <svg viewBox="0 0 24 24" className="size-3 shrink-0 text-sona">
            <path d={STAR_PATH} fill="currentColor" />
          </svg>
          <span className={cx("w-px flex-1", joined === "last" ? "bg-transparent" : "bg-sona/70")} />
        </span>
      )}
      <Link href={`/product/${l.slug}`} onClick={onClose} className={cx("block h-25 w-20 shrink-0 overflow-hidden rounded-sm bg-chaandi", joined !== "none" && "ml-5")}>
        {l.image && <Picture src={l.image} alt="" sizes="80px" />}
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={`/product/${l.slug}`} onClick={onClose} className="line-clamp-2 text-[15px] font-medium leading-snug hover:underline">
              {l.title}
            </Link>
            {l.variantLabel && <p className="text-sm text-ink-muted">{l.variantLabel}</p>}
            <LineNotes l={l} />
          </div>
          <p className="tnum shrink-0 text-[15px] font-medium">{rs(l.lineTotal)}</p>
        </div>
        {l.problem && <p className="mt-1.5 text-sm text-error">{lineProblem(l)}</p>}
        <div className="mt-2 flex items-center justify-between">
          <div className="inline-flex items-center rounded-md border border-line" role="group" aria-label={`Quantity of ${l.title}`}>
            <button type="button" className="grid size-11 place-items-center text-lg disabled:opacity-40" onClick={() => setQty(l.key, l.qty - 1)} aria-label="One fewer" disabled={l.qty <= 1}>
              −
            </button>
            <span className="tnum w-8 text-center text-[15px]" aria-live="polite">
              {l.qty}
            </span>
            <button type="button" className="grid size-11 place-items-center text-lg disabled:opacity-40" onClick={() => setQty(l.key, l.qty + 1)} aria-label="One more" disabled={l.qty >= max}>
              +
            </button>
          </div>
          <button type="button" onClick={() => remove(l.key)} className="min-h-11 px-2 text-sm text-ink-muted underline underline-offset-4 hover:text-ink">
            Remove
          </button>
        </div>
      </div>
    </li>
  );
}

export function BagLines({ quote, onClose }: { quote: Quote; onClose?: () => void }) {
  // Pieces from one look sit together and are joined by the line.
  const groups = new Map<string, QuoteLine[]>();
  for (const l of quote.lines) {
    const k = l.lookId ?? `solo:${l.key}`;
    groups.set(k, [...(groups.get(k) ?? []), l]);
  }
  return (
    <ul className="divide-y divide-line">
      {[...groups.values()].flatMap((g) =>
        g.map((l, i) => <Line key={l.key} l={l} onClose={onClose} joined={g.length < 2 ? "none" : i === 0 ? "first" : i === g.length - 1 ? "last" : "middle"} />),
      )}
    </ul>
  );
}

export function FreeDelivery({ quote }: { quote: Quote }) {
  if (!quote.freeDeliveryThreshold) return null;
  const pct = Math.min(100, Math.round(((quote.freeDeliveryThreshold - quote.amountToFreeDelivery) / quote.freeDeliveryThreshold) * 100));
  const reached = quote.amountToFreeDelivery <= 0;
  return (
    <div className="rounded-md bg-chaandi px-4 py-3">
      <p className="text-sm">
        {reached ? (
          <span className="font-semibold text-success">Delivery is free on this order.</span>
        ) : (
          <>
            Add <span className="tnum font-semibold">{rs(quote.amountToFreeDelivery)}</span> more for free delivery.
          </>
        )}
      </p>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-raat/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Progress to free delivery">
        <div className={cx("h-full rounded-full transition-[width] duration-500", reached ? "bg-success" : "bg-sona")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function CouponBox() {
  const { items, quote, couponCode, setCoupon } = useBag();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [openBox, setOpenBox] = useState(false);

  if (couponCode && quote?.coupon) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-md border border-success/30 bg-success-bg px-4 py-2.5 text-sm">
        <span>
          Code <strong className="font-semibold">{quote.coupon.code}</strong> applied
        </span>
        <button type="button" onClick={() => setCoupon("")} className="min-h-11 px-1 underline underline-offset-4">
          Remove
        </button>
      </div>
    );
  }
  const stale = couponCode && quote?.couponError;
  if (!openBox && !stale) {
    return (
      <button type="button" onClick={() => setOpenBox(true)} className="min-h-11 text-sm font-medium underline underline-offset-4">
        Have a code?
      </button>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const c = code.trim().toUpperCase();
        if (!c) return setErr("Type your code first.");
        setBusy(true);
        setErr(null);
        try {
          await call("/coupons/check", { body: { code: c, items } });
          setCoupon(c);
          setCode("");
        } catch (e2) {
          setErr(errorMessage(e2));
        } finally {
          setBusy(false);
        }
      }}
    >
      <label htmlFor="coupon" className="mb-1.5 block text-sm font-semibold">
        Discount code
      </label>
      <div className="flex gap-2">
        <input id="coupon" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" className="min-h-12 min-w-0 flex-1 rounded-md border border-line bg-white px-3.5 uppercase focus:border-raat focus:outline-none focus:ring-2 focus:ring-raat/15" aria-invalid={!!err || undefined} aria-describedby={err || stale ? "coupon-err" : undefined} />
        <Button type="submit" variant="secondary" loading={busy} className="min-h-12">
          Apply
        </Button>
      </div>
      {(err || stale) && (
        <p id="coupon-err" role="alert" className="mt-1.5 text-sm text-error">
          {err ?? quote?.couponError}
        </p>
      )}
    </form>
  );
}

const TotalRow = ({ k, v, strong, tone }: { k: string; v: string; strong?: boolean; tone?: string }) => (
  <div className={cx("flex items-baseline justify-between gap-4", strong ? "text-lg font-semibold" : "text-[15px]", tone)}>
    <dt>{k}</dt>
    <dd className="tnum">{v}</dd>
  </div>
);

export function Totals({ quote, showDelivery, quoting }: { quote: Quote; showDelivery?: boolean; quoting?: boolean }) {
  return (
    <dl className={cx("space-y-1.5 transition-opacity", quoting && "opacity-60")} aria-busy={quoting || undefined}>
      <TotalRow k="Subtotal" v={rs(quote.subtotal)} />
      {quote.discount > 0 && <TotalRow k={`Discount${quote.coupon ? ` (${quote.coupon.code})` : ""}`} v={`− ${rs(quote.discount)}`} tone="text-success" />}
      {quote.advanceDiscount > 0 && <TotalRow k="Advance payment discount" v={`− ${rs(quote.advanceDiscount)}`} tone="text-success" />}
      {showDelivery ? <TotalRow k="Delivery" v={quote.deliveryFee === 0 ? "Free" : rs(quote.deliveryFee)} /> : <TotalRow k="Delivery" v={quote.amountToFreeDelivery <= 0 || quote.freeDelivery ? "Free" : "Shown at checkout, by city"} />}
      <div className="border-t border-line pt-2">
        <TotalRow k={showDelivery ? "Total to pay" : "Total before delivery"} v={rs(showDelivery ? quote.total : quote.total - quote.deliveryFee)} strong />
      </div>
    </dl>
  );
}

export function QuoteLoading() {
  return (
    <div className="grid place-items-center py-16 text-ink-muted" role="status">
      <Spinner className="size-6" />
      <span className="sr-only">Checking prices and stock</span>
    </div>
  );
}
