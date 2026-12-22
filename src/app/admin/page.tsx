"use client";

import Link from "next/link";
import { useState } from "react";
import { DateRange, defaultRange, rangeQuery } from "@/components/admin/DateRange";
import type { Range } from "@/components/admin/DateRange";
import { useNotices } from "@/components/admin/Notices";
import { Card, ErrorState, Loading, PageHeader, Stat } from "@/components/admin/ui";
import { Button, ButtonLink } from "@/components/ui/Button";
import { cx, pkDate, rs, timeAgo } from "@/lib/format";
import { useLoad } from "@/lib/admin/hooks";
import { useAdmin } from "@/lib/admin/session";

interface Dashboard {
  needsYou: { toPack: number; paymentsToCheck: number; toCall: number; returnsToInspect: number; lowStock: number; failedJobs: number; manualMessages: number; refundsDue: number; exchangeRequests: number; customToQuote: number; customToMake: number; customNextDue: string | null };
  stats: { sales: number; orders: number; deliveredOrders: number; averageOrder: number; confirmationRate: number | null; deliveryRate: number | null; returnRate: number | null };
  byDay: { date: string; orders: number; sales: number }[];
}

const pct = (n: number | null) => (n === null ? "No data yet" : `${n}%`);

export default function AdminHome() {
  const user = useAdmin();
  const notices = useNotices();
  const [range, setRange] = useState<Range>(defaultRange);
  const { data, error, loading, reload } = useLoad<Dashboard>(`/admin/dashboard${rangeQuery(range)}`);

  const newOrders = notices.items.filter((n) => !n.read && n.kind === "new_order");
  const n = data?.needsYou;
  const rows: { label: string; hint: string; count: number; href: string }[] = n
    ? [
        { label: "Custom requests to quote", hint: "Set a price and send the quote", count: n.customToQuote, href: "/admin/custom?status=new" },
        { label: "Custom sets to make", hint: n.customNextDue ? `Next one due ${pkDate(n.customNextDue)}` : "Paid and waiting to be made", count: n.customToMake, href: "/admin/custom?view=board" },
        { label: "Orders to pack", hint: "Confirmed and waiting for you", count: n.toPack, href: "/admin/orders?status=confirmed,packed" },
        { label: "Payments to check", hint: "Advance payments with a screenshot", count: n.paymentsToCheck, href: "/admin/orders?payment=awaiting_verification" },
        { label: "Orders to call", hint: "No reply to the confirmation messages", count: n.toCall, href: "/admin/orders/call-list" },
        { label: "Returns to inspect", hint: "Decide what goes back on sale", count: n.returnsToInspect, href: "/admin/orders?status=returned" },
        { label: "Low stock", hint: "Pieces at or under their low level", count: n.lowStock, href: "/admin/stock?low=1" },
        ...(n.manualMessages ? [{ label: "Messages to send by hand", hint: "One tap each on WhatsApp", count: n.manualMessages, href: "/admin/system" }] : []),
        ...(n.refundsDue ? [{ label: "Refunds due", hint: "Send the money back, then mark refunded", count: n.refundsDue, href: "/admin/orders?payment=refund_due" }] : []),
        ...(n.exchangeRequests ? [{ label: "Exchange requests", hint: "Customers waiting for an answer", count: n.exchangeRequests, href: "/admin/orders?status=delivered" }] : []),
        ...(n.failedJobs ? [{ label: "Failed jobs", hint: "Something didn't run. Retry it", count: n.failedJobs, href: "/admin/system" }] : []),
      ]
    : [];
  const maxDay = Math.max(1, ...(data?.byDay ?? []).map((d) => d.orders));

  return (
    <>
      <PageHeader title={`Salaam, ${user.name.split(" ")[0]}`} actions={<ButtonLink href="/admin/orders/new" variant="secondary">New order</ButtonLink>} />

      {newOrders.length > 0 && (
        <section aria-label="New orders" className="mb-6 rounded-lg border border-sona bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 className="text-lg">
              New orders <span className="tnum">({newOrders.length})</span>
            </h2>
            <Button variant="ghost" size="sm" className="min-h-11" onClick={() => void notices.markRead(newOrders.map((x) => x.id)).catch(() => undefined)}>
              Mark all read
            </Button>
          </div>
          <ul className="divide-y divide-line">
            {newOrders.map((x) => (
              <li key={x.id}>
                <button type="button" onClick={() => notices.open(x)} className="flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-chaandi/50">
                  <span className="min-w-0">
                    <span className="block font-semibold">{x.title}</span>
                    {x.body && <span className="block truncate text-sm text-ink-muted">{x.body}</span>}
                    <span className="block text-xs text-ink-muted">{timeAgo(x.createdAt)}</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-rani">Open</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="needs-you">
        <h2 id="needs-you" className="mb-3 text-xl">
          What needs you now
        </h2>
        {error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data ? (
          <Loading rows={5} />
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
            {rows.map((r) => (
              <li key={r.label}>
                <Link href={r.href} className="flex min-h-[68px] items-center gap-4 px-4 py-3 hover:bg-chaandi/50">
                  <span className={cx("tnum grid size-12 shrink-0 place-items-center rounded-full font-display text-xl", r.count > 0 ? "bg-raat text-white" : "bg-chaandi text-ink-muted")}>{r.count}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{r.label}</span>
                    <span className="block text-sm text-ink-muted">{r.count > 0 ? r.hint : "Nothing waiting"}</span>
                  </span>
                  <svg viewBox="0 0 20 20" className="size-5 shrink-0 text-ink-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m8 5 5 5-5 5" />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="numbers" className="mt-8">
        <h2 id="numbers" className="mb-3 text-xl">
          How the shop is doing
        </h2>
        <DateRange value={range} onChange={setRange} />
        <div className={cx("mt-4", loading && data && "opacity-60")} aria-busy={loading || undefined}>
          {error && data && <ErrorState message={error} onRetry={reload} />}
          {data && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                <Stat label="Sales" value={rs(data.stats.sales)} hint={`Counted when delivered (${data.stats.deliveredOrders} delivered)`} />
                <Stat label="Orders placed" value={data.stats.orders} />
                <Stat label="Average order" value={rs(data.stats.averageOrder)} />
                <Stat label="Confirmed" value={pct(data.stats.confirmationRate)} hint="Of orders that got an answer" />
                <Stat label="Delivered" value={pct(data.stats.deliveryRate)} hint="Of parcels that finished their trip" />
                <Stat label="Returned" value={pct(data.stats.returnRate)} hint="Of parcels that finished their trip" />
              </div>
              <Card title="Orders by day" className="mt-4">
                {data.byDay.length === 0 ? (
                  <p className="text-ink-muted">No orders in these dates yet. They will show here day by day.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {data.byDay.map((d) => (
                      <li key={d.date} className="flex items-center gap-3 text-sm">
                        <span className="tnum w-24 shrink-0 text-ink-muted">{d.date}</span>
                        <span className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-chaandi" aria-hidden="true">
                          <span className="block h-full rounded-full bg-raat" style={{ width: `${(d.orders / maxDay) * 100}%` }} />
                        </span>
                        <span className="tnum w-8 shrink-0 text-right font-semibold">{d.orders}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </>
          )}
        </div>
      </section>
    </>
  );
}
