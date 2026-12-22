"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Wordmark } from "@/components/Logo";
import { ErrorState, Loading } from "@/components/admin/ui";
import { ItemNotes } from "@/components/admin/orders/ItemNotes";
import { Button, buttonClass } from "@/components/ui/Button";
import { cx, formatPkMobile, pkDate, rs } from "@/lib/format";
import { useLoad } from "@/lib/admin/hooks";
import { METHOD_LABEL } from "@/lib/admin/labels";
import type { OrderDetail, Settings } from "@/lib/admin/types";

/** One fine constellation line: the only decoration on the slip. */
function Constellation() {
  const pts: [number, number][] = [
    [4, 14],
    [58, 6],
    [120, 16],
    [190, 5],
    [262, 13],
    [330, 4],
    [396, 12],
  ];
  return (
    <svg viewBox="0 0 400 20" className="h-5 w-full text-sona" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
      {pts.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="1.6" fill="currentColor" />
      ))}
    </svg>
  );
}

function PrintDoc() {
  const { id } = useParams<{ id: string }>();
  const doc = useSearchParams().get("doc") === "label" ? "label" : "slip";
  const { data, error, reload } = useLoad<OrderDetail>(`/admin/orders/${id}`);
  const settings = useLoad<{ settings: Settings }>("/admin/settings");

  if (error && !data) return <div className="p-6"><ErrorState message={error} onRetry={reload} /></div>;
  if (!data) return <div className="p-6"><Loading rows={5} label="Loading the order" /></div>;

  const o = data.order;
  const biz = settings.data?.settings.business;
  const pieces = o.items.reduce((s, i) => s + i.qty, 0);

  return (
    <div className="min-h-dvh bg-chaandi print:bg-white">
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-line bg-white px-4 py-3">
        <Link href={`/admin/orders/${id}`} className="inline-flex min-h-11 items-center font-semibold text-raat underline underline-offset-2">
          Back to order {o.number}
        </Link>
        <div className="flex flex-wrap gap-2">
          <Link href={`/admin/orders/${id}/print?doc=slip`} aria-current={doc === "slip" ? "page" : undefined} className={buttonClass(doc === "slip" ? "night" : "secondary")}>
            Packing slip
          </Link>
          <Link href={`/admin/orders/${id}/print?doc=label`} aria-current={doc === "label" ? "page" : undefined} className={buttonClass(doc === "label" ? "night" : "secondary")}>
            Address label
          </Link>
          <Button onClick={() => window.print()}>Print</Button>
        </div>
      </div>

      {doc === "slip" ? (
        <article className="mx-auto my-6 w-full max-w-[720px] bg-white p-8 text-raat shadow-sm print:my-0 print:max-w-none print:p-0 print:shadow-none">
          <header className="flex items-end justify-between gap-4">
            <Wordmark height={26} className="text-raat" />
            <div className="text-right">
              <p className="tnum font-display text-2xl">{o.number}</p>
              <p className="text-sm text-ink-muted">{pkDate(o.createdAt)}</p>
            </div>
          </header>
          <div className="my-4">
            <Constellation />
          </div>

          <div className="grid grid-cols-2 gap-6 text-[15px]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Packed for</p>
              <p className="mt-1 font-semibold">{o.customer.name}</p>
              <p className="tnum">{formatPkMobile(o.customer.phone)}</p>
              <p className="whitespace-pre-wrap">
                {o.customer.address}
                {o.customer.landmark ? `\nNear ${o.customer.landmark}` : ""}
                {`\n${o.customer.city}`}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Payment</p>
              <p className="mt-1">{METHOD_LABEL[o.paymentMethod]}</p>
              <p className="tnum font-semibold">{o.codAmount > 0 ? `Cash to collect: ${rs(o.codAmount)}` : "Paid in advance. Nothing to collect."}</p>
              {o.courier?.trackingNumber && (
                <p className="tnum mt-2">
                  {o.courier.name} · {o.courier.trackingNumber}
                </p>
              )}
            </div>
          </div>

          <table className="tnum mt-6 w-full border-collapse text-[15px]">
            <thead>
              <tr className="border-b border-raat text-left text-xs uppercase tracking-wide text-ink-muted">
                <th className="w-8 py-2 font-semibold" scope="col">
                  <span className="sr-only">Packed</span>
                </th>
                <th className="py-2 font-semibold" scope="col">Piece</th>
                <th className="py-2 text-right font-semibold" scope="col">Qty</th>
                <th className="py-2 text-right font-semibold" scope="col">Price</th>
                <th className="py-2 text-right font-semibold" scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {o.items.map((i) => (
                <tr key={i._id} className="border-b border-line align-top">
                  <td className="py-2.5">
                    <span className="inline-block size-4 border border-raat" aria-hidden="true" />
                  </td>
                  <td className="py-2.5">
                    <span className="font-semibold">{i.title}</span>
                    <span className="block text-sm text-ink-muted">
                      {i.variantLabel ? `${i.variantLabel} · ` : ""}
                      {i.sku}
                    </span>
                    <ItemNotes item={i} />
                  </td>
                  <td className="py-2.5 text-right">{i.qty}</td>
                  <td className="py-2.5 text-right">{rs(i.unitPrice)}</td>
                  <td className="py-2.5 text-right">{rs(i.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="tnum ml-auto mt-4 w-full max-w-[280px] text-[15px]">
            <div className="flex justify-between py-0.5"><span>Pieces ({pieces})</span><span>{rs(o.subtotal)}</span></div>
            {o.discount + o.advanceDiscount > 0 && <div className="flex justify-between py-0.5"><span>Discount</span><span>− {rs(o.discount + o.advanceDiscount)}</span></div>}
            <div className="flex justify-between py-0.5"><span>Delivery</span><span>{o.deliveryFee === 0 ? "Free" : rs(o.deliveryFee)}</span></div>
            <div className="mt-1 flex justify-between border-t border-raat pt-1.5 text-lg font-semibold"><span>Total</span><span>{rs(o.total)}</span></div>
          </div>

          {o.customer.note && (
            <p className="mt-5 text-[15px]">
              <span className="font-semibold">Customer note:</span> {o.customer.note}
            </p>
          )}

          <footer className="mt-10 border-t border-line pt-4 text-sm text-ink-muted">
            <p className="font-display text-base text-raat">Thank you for choosing Das Sitare.</p>
            <p className="mt-1">Something not right? Message us within the exchange window and we will sort it out.</p>
            {biz && (
              <p className="tnum mt-1">
                {[biz.whatsapp ? `WhatsApp ${formatPkMobile(biz.whatsapp)}` : "", biz.email, biz.instagram].filter(Boolean).join(" · ")}
              </p>
            )}
          </footer>
        </article>
      ) : (
        <article className="mx-auto my-6 w-full max-w-[420px] border border-raat bg-white p-6 text-raat print:my-0 print:border-0">
          <div className="flex items-center justify-between gap-3 border-b border-raat pb-3">
            <Wordmark height={16} />
            <p className="tnum font-semibold">{o.number}</p>
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-ink-muted">Deliver to</p>
          <p className="mt-1 text-2xl font-semibold leading-tight">{o.customer.name}</p>
          <p className="tnum mt-1 text-xl">{formatPkMobile(o.customer.phone)}</p>
          <p className="mt-2 whitespace-pre-wrap text-lg leading-snug">
            {o.customer.address}
            {o.customer.landmark ? `\nNear ${o.customer.landmark}` : ""}
          </p>
          <p className="mt-1 text-2xl font-semibold uppercase">{o.customer.city}</p>

          <div className={cx("tnum mt-4 border-2 border-raat p-3 text-center", o.codAmount === 0 && "border")}>
            {o.codAmount > 0 ? (
              <>
                <p className="text-sm font-semibold uppercase tracking-wide">Cash on delivery</p>
                <p className="text-3xl font-semibold">{rs(o.codAmount)}</p>
              </>
            ) : (
              <p className="text-lg font-semibold uppercase tracking-wide">Paid. Collect nothing.</p>
            )}
          </div>

          <p className="tnum mt-3 text-sm">
            {pieces} piece{pieces === 1 ? "" : "s"}
            {o.courier?.trackingNumber ? ` · ${o.courier.name} ${o.courier.trackingNumber}` : ""}
          </p>

          <div className="mt-4 border-t border-line pt-3 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">From</p>
            <p className="font-semibold">{biz?.name || "Das Sitare"}</p>
            {biz && (biz.returnAddress || biz.address) && <p className="whitespace-pre-wrap">{biz.returnAddress || biz.address}</p>}
            {biz?.phone && <p className="tnum">{biz.phone}</p>}
          </div>
        </article>
      )}
    </div>
  );
}

export default function PrintPage() {
  return (
    <Suspense fallback={<p role="status" className="p-6 text-ink-muted">Loading…</p>}>
      <PrintDoc />
    </Suspense>
  );
}
