import Link from "next/link";
import { Picture } from "@/components/Picture";
import { pkDate, rs } from "@/lib/format";
import { formatHands, isMeasurements } from "@/lib/measurements";
import type { PublicOrder } from "@/lib/types";
import { STAR_PATH } from "@/components/brand-paths";
import { StarLine } from "./Constellation";

const STAGES = ["Received", "Confirmed", "Packed", "On its way", "Delivered"];
const STAGE_OF: Record<string, number> = { pending_confirmation: 0, confirmed: 1, packed: 2, dispatched: 3, out_for_delivery: 3, delivered: 4 };

const PAY: Record<string, string> = { cod: "Cash on delivery", bank: "Bank transfer", easypaisa: "Easypaisa", jazzcash: "JazzCash" };
const PAY_STATUS: Record<string, string> = {
  cod_due: "Pay the rider on delivery",
  awaiting_verification: "Waiting for your payment",
  paid: "Paid",
  cod_collected: "Paid on delivery",
  refund_due: "Refund on its way",
  refunded: "Refunded",
};

export function statusLine(o: PublicOrder) {
  switch (o.orderStatus) {
    case "pending_confirmation":
      return o.paymentMethod === "cod" ? "Waiting for you to confirm." : o.payment?.submittedAt ? "We're checking your payment." : "Waiting for your payment.";
    case "confirmed":
      if (o.isCustom) return o.customReady ? "Your set is ready. We're packing it." : "Payment received. We're making your set.";
      return "Confirmed. We're packing it.";
    case "packed":
      return "Packed and waiting for the courier.";
    case "dispatched":
      return "On its way to you.";
    case "out_for_delivery":
      return "Out for delivery today.";
    case "delivered":
      return "Delivered. Enjoy!";
    case "cancelled":
      return "This order was cancelled.";
    case "returning":
      return "This parcel is on its way back to us.";
    case "returned":
      return "This parcel came back to us.";
    default:
      return o.statusLabel;
  }
}

/** The night header with the star line, shared by tracking and the signed order page. */
export function OrderHeader({ o }: { o: PublicOrder }) {
  const off = ["cancelled", "returning", "returned"].includes(o.orderStatus);
  return (
    <div className="on-night rounded-md bg-raat px-5 py-7 text-white md:px-9 md:py-9">
      <p className="tnum text-sm text-white/65">
        Order {o.number} · {pkDate(o.createdAt)}
      </p>
      <h1 className="mt-1 text-[28px] md:text-4xl">{statusLine(o)}</h1>
      <div className="mt-7">
        <StarLine stages={STAGES} current={STAGE_OF[o.orderStatus] ?? 0} problem={off ? o.orderStatus : undefined} />
      </div>
      {o.courier?.trackingNumber && (
        <p className="mt-6 text-sm text-white/80">
          {o.courier.name || "Courier"} tracking number: <span className="tnum select-all font-semibold text-white">{o.courier.trackingNumber}</span>
          {o.courier.trackingUrl && /^https:\/\//.test(o.courier.trackingUrl) && (
            <>
              {" · "}
              <a href={o.courier.trackingUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                Track with the courier
              </a>
            </>
          )}
        </p>
      )}
      {o.codAmount > 0 && ["confirmed", "packed", "dispatched", "out_for_delivery"].includes(o.orderStatus) && (
        <p className="mt-2 text-sm text-white/80">
          Please keep <span className="tnum font-semibold text-white">{rs(o.codAmount)}</span> ready for the rider.
        </p>
      )}
    </div>
  );
}

const MoneyRow = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => (
  <div className={strong ? "flex justify-between gap-4 text-lg font-semibold" : "flex justify-between gap-4 text-[15px]"}>
    <dt>{k}</dt>
    <dd className="tnum">{v}</dd>
  </div>
);

export function OrderItems({ o }: { o: PublicOrder }) {
  return (
    <section className="rounded-md bg-white p-5" aria-label="Order details">
      <ul className="divide-y divide-line">
        {o.items.map((i) => (
          <li key={i.id} className="flex gap-3 py-3 first:pt-0">
            {i.slug ? (
              <Link href={`/product/${i.slug}`} className="block h-20 w-16 shrink-0 overflow-hidden rounded-sm bg-chaandi">
                {i.image && <Picture src={i.image} alt="" sizes="64px" />}
              </Link>
            ) : (
              // A custom set has no product page: show the star instead of a photo.
              <span className="grid h-20 w-16 shrink-0 place-items-center rounded-sm bg-chaandi" aria-hidden="true">
                <svg viewBox="0 0 24 24" className="size-6 text-sona">
                  <path d={STAR_PATH} fill="currentColor" />
                </svg>
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-[15px] font-medium leading-snug">{i.title}</p>
              <p className="tnum text-sm text-ink-muted">
                {i.variantLabel ? `${i.variantLabel} · ` : ""}Qty {i.qty}
              </p>
              {i.madeToOrder && !!i.makingDays && (
                <p className="text-sm text-ink-muted">
                  Made to order. Ready to ship in {i.makingDays} {i.makingDays === 1 ? "day" : "days"}.
                </p>
              )}
              {isMeasurements(i.measurements) && (
                <p className="tnum text-sm text-ink-muted">
                  Your measurements: left {formatHands(i.measurements).left}, right {formatHands(i.measurements).right}
                </p>
              )}
            </div>
            <p className="tnum shrink-0 text-[15px] font-medium">{rs(i.lineTotal)}</p>
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-1.5 border-t border-line pt-3">
        <MoneyRow k="Subtotal" v={rs(o.subtotal)} />
        {o.discount > 0 && <MoneyRow k="Discount" v={`− ${rs(o.discount)}`} />}
        {o.advanceDiscount > 0 && <MoneyRow k="Advance payment discount" v={`− ${rs(o.advanceDiscount)}`} />}
        <MoneyRow k="Delivery" v={o.deliveryFee ? rs(o.deliveryFee) : "Free"} />
        <div className="border-t border-line pt-2">
          <MoneyRow k="Total" v={rs(o.total)} strong />
        </div>
        {o.isCustom && o.codAmount > 0 && (
          <>
            <MoneyRow k="Paid in advance" v={rs(o.payNow ?? o.total)} />
            <MoneyRow k="To pay on delivery" v={rs(o.codAmount)} />
          </>
        )}
      </dl>
      <p className="mt-3 text-sm text-ink-muted">
        {PAY[o.paymentMethod] ?? o.paymentMethod} · {PAY_STATUS[o.paymentStatus] ?? o.paymentStatus}
      </p>
    </section>
  );
}

export function DeliverTo({ o }: { o: PublicOrder }) {
  return (
    <section className="rounded-md bg-white p-5" aria-label="Delivery address">
      <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Delivering to</h2>
      <p className="mt-2 text-[15px]">
        {o.customer.name}
        <br />
        {o.customer.address}
        {o.customer.landmark ? (
          <>
            <br />
            Near {o.customer.landmark}
          </>
        ) : null}
        <br />
        {o.customer.city}
        <br />
        <span className="tnum text-ink-muted">{o.customer.phone}</span>
      </p>
    </section>
  );
}
