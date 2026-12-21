"use client";

import Link from "next/link";
import { useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Notice } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { DateRange, defaultRange, rangeQuery } from "@/components/admin/DateRange";
import type { Range } from "@/components/admin/DateRange";
import { Bar, Card, Confirm, Empty, ErrorState, ListState, Loading, PageHeader, Stat } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { cx, pkDate, rs } from "@/lib/format";
import { pkToday, toInt, useAction, useLoad } from "@/lib/admin/hooks";

interface Reports {
  profit: { revenue: number; productCost: number; deliveryCost: number; returnCost: number; adSpend: number; profit: number; deliveredOrders: number; returnedOrders: number };
  bestSellers: { title: string; sku: string; qty: number; revenue: number }[];
  cities: { city: string; orders: number; delivered: number; returned: number }[];
  coupons: { code: string; orders: number; delivered: number; revenue: number }[];
  campaigns: { campaign: string; source: string; orders: number; delivered: number; revenue: number; spend: number }[];
  returns: { id: string; number: string; city: string; total: number; returnedAt?: string }[];
}

interface AdSpendEntry {
  _id: string;
  date: string;
  campaign: string;
  amount: number;
}

interface Col<T> {
  head: string;
  cell: (row: T) => ReactNode;
  num?: boolean;
}

/** A table on wide screens; one small card per row on a phone. The first column is the row's title. */
function DataTable<T>({ rows, cols, keyOf }: { rows: T[]; cols: Col<T>[]; keyOf: (row: T) => string }) {
  const [first, ...rest] = cols;
  if (!first) return null;
  return (
    <>
      <ul className="divide-y divide-line sm:hidden">
        {rows.map((r) => (
          <li key={keyOf(r)} className="px-4 py-3">
            <div className="font-semibold">{first.cell(r)}</div>
            <dl className="mt-1 space-y-0.5 text-sm">
              {rest.map((c) => (
                <div key={c.head} className="flex items-center justify-between gap-4">
                  <dt className="shrink-0 text-ink-muted">{c.head}</dt>
                  <dd className={cx("min-w-0 text-right", c.num && "tnum")}>{c.cell(r)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full text-left text-[15px]">
          <thead>
            <tr className="border-b border-line text-sm text-ink-muted">
              {cols.map((c) => (
                <th key={c.head} scope="col" className={cx("px-4 py-2.5 font-semibold", c.num && "text-right")}>
                  {c.head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={keyOf(r)}>
                {cols.map((c) => (
                  <td key={c.head} className={cx("px-4 py-2.5 align-middle", c.num && "tnum text-right")}>
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function WithBar({ children, value, max, tone }: { children: ReactNode; value: number; max: number; tone?: "night" | "sona" | "success" | "error" }) {
  return (
    <div className="min-w-24">
      <div className="mb-1">{children}</div>
      <Bar value={value} max={max} tone={tone} />
    </div>
  );
}

function pct(a: number, b: number) {
  return b > 0 ? `${Math.round((a / b) * 100)}%` : "0%";
}

function ProfitCard({ p }: { p: Reports["profit"] }) {
  const lines: { label: string; value: number; hint?: string }[] = [
    { label: "Product cost", value: p.productCost, hint: "Unit cost of the pieces delivered" },
    { label: "Delivery", value: p.deliveryCost, hint: "What the courier charges you per parcel" },
    { label: "Returns", value: p.returnCost, hint: "Courier charges for returned parcels and pieces written off" },
    { label: "Ad spend", value: p.adSpend, hint: "From the entries below" },
  ];
  const max = Math.max(p.revenue, 1);
  return (
    <Card title="Profit">
      <div className="space-y-3">
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-semibold">Revenue</span>
            <span className="tnum font-semibold">{rs(p.revenue)}</span>
          </div>
          <p className="mb-1 text-sm text-ink-muted">
            Counted when delivered: {p.deliveredOrders} {p.deliveredOrders === 1 ? "order" : "orders"}
          </p>
          <Bar value={p.revenue} max={max} tone="success" />
        </div>
        {lines.map((l) => (
          <div key={l.label}>
            <div className="flex items-baseline justify-between gap-3">
              <span>Less {l.label.toLowerCase()}</span>
              <span className="tnum">{rs(l.value)}</span>
            </div>
            {l.hint && <p className="mb-1 text-sm text-ink-muted">{l.hint}</p>}
            <Bar value={l.value} max={max} tone="sona" />
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
          <span className="font-display text-xl">{p.profit < 0 ? "Loss" : "Profit"}</span>
          <span className={cx("tnum font-display text-2xl", p.profit < 0 ? "text-error" : "text-success")}>{rs(Math.abs(p.profit))}</span>
        </div>
        <p className="text-sm text-ink-muted">
          Set what the courier charges you in <Link href="/admin/settings?tab=delivery" className="font-semibold text-raat underline underline-offset-4">Settings, Delivery</Link>.
        </p>
      </div>
    </Card>
  );
}

function AdSpendCard({ onChanged }: { onChanged: () => void }) {
  const toast = useToast();
  const { data, loading, error, reload } = useLoad<{ entries: AdSpendEntry[] }>("/admin/ad-spend");
  const act = useAction();
  const [date, setDate] = useState(pkToday());
  const [campaign, setCampaign] = useState("");
  const [amount, setAmount] = useState("");
  const [local, setLocal] = useState<Record<string, string>>({});
  const [toDelete, setToDelete] = useState<AdSpendEntry | null>(null);
  const [showAll, setShowAll] = useState(false);

  async function add() {
    const errs: Record<string, string> = {};
    const n = toInt(amount);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errs.date = "Choose the day.";
    if (!campaign.trim()) errs.campaign = "Enter the campaign name.";
    if (n === null || n < 0) errs.amount = "Enter whole rupees, e.g. 1500.";
    setLocal(errs);
    if (Object.keys(errs).length) return;
    const ok = await act.run("add", async () => {
      await call("/admin/ad-spend", { method: "POST", body: { date, campaign: campaign.trim(), amount: n } });
      return true;
    });
    if (ok) {
      toast("Ad spend saved");
      setAmount("");
      reload();
      onChanged();
    }
  }

  async function remove() {
    if (!toDelete) return;
    const ok = await act.run("delete", async () => {
      await call(`/admin/ad-spend/${toDelete._id}`, { method: "DELETE" });
      return true;
    });
    if (ok) {
      toast("Entry removed");
      setToDelete(null);
      reload();
      onChanged();
    }
  }

  const entries = data?.entries ?? [];
  const shown = showAll ? entries : entries.slice(0, 10);

  return (
    <Card title="Ad spend">
      <p className="mb-3 text-sm text-ink-muted">Enter what you spent per day and campaign. Use the same campaign name as in your ad links (utm_campaign) so it lines up above. Saving the same day and campaign again replaces the amount.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
        className="grid gap-3 sm:grid-cols-[160px_1fr_140px_auto] sm:items-start"
      >
        <Input label="Day" type="date" value={date} max={pkToday()} onChange={(e) => setDate(e.target.value)} error={local.date ?? act.fields.date} />
        <Input label="Campaign" value={campaign} maxLength={200} onChange={(e) => setCampaign(e.target.value)} placeholder="e.g. eid_jhumkas" error={local.campaign ?? act.fields.campaign} />
        <Input label="Amount (Rs)" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="1500" error={local.amount ?? act.fields.amount} />
        <Button type="submit" variant="night" className="min-h-12 sm:mt-[26px]" loading={act.busy === "add"} loadingText="Saving…">
          Save spend
        </Button>
      </form>
      {act.error && act.busy === null && !toDelete && Object.keys(act.fields).length === 0 && <Notice tone="error" className="mt-3">{act.error}</Notice>}

      <div className="mt-5">
        <ListState loading={loading} error={error} onRetry={reload} hasData={!!data} rows={2} isEmpty={entries.length === 0} empty={<Empty>Your ad spend entries will appear here. Add the first one above.</Empty>}>
          <ul className="divide-y divide-line rounded-md border border-line">
            {shown.map((e) => (
              <li key={e._id} className="flex items-center justify-between gap-3 py-1 pl-4 pr-1">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{e.campaign}</span>
                  <span className="block text-sm text-ink-muted">{pkDate(`${e.date}T12:00:00+05:00`)}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <span className="tnum font-semibold">{rs(e.amount)}</span>
                  <Button variant="ghost" size="sm" className="min-h-11" onClick={() => { act.clear(); setToDelete(e); }} aria-label={`Remove ${e.campaign} on ${e.date}`}>
                    Remove
                  </Button>
                </span>
              </li>
            ))}
          </ul>
          {entries.length > 10 && (
            <Button variant="ghost" className="mt-2" onClick={() => setShowAll((s) => !s)}>
              {showAll ? "Show fewer" : `Show all ${entries.length}`}
            </Button>
          )}
        </ListState>
      </div>

      <Confirm open={!!toDelete} onClose={() => setToDelete(null)} onConfirm={() => void remove()} title="Remove this entry?" confirmLabel="Remove entry" loading={act.busy === "delete"} error={toDelete ? act.error : null}>
        {toDelete && (
          <p>
            {toDelete.campaign}, {pkDate(`${toDelete.date}T12:00:00+05:00`)}, <span className="tnum">{rs(toDelete.amount)}</span>. Profit will be recalculated without it.
          </p>
        )}
      </Confirm>
    </Card>
  );
}

export default function ReportsPage() {
  const [range, setRange] = useState<Range>(defaultRange);
  const { data, loading, error, reload } = useLoad<Reports>(`/admin/reports${rangeQuery(range)}`);

  const bestMax = Math.max(1, ...(data?.bestSellers ?? []).map((b) => b.qty));
  const cityMax = Math.max(1, ...(data?.cities ?? []).map((c) => c.orders));
  const couponMax = Math.max(1, ...(data?.coupons ?? []).map((c) => c.orders));
  const campMax = Math.max(1, ...(data?.campaigns ?? []).map((c) => Math.max(c.revenue, c.spend)));

  return (
    <>
      <PageHeader title="Reports" sub="Revenue is counted when an order is delivered. Demo orders are left out." />
      <div className="mb-5">
        <DateRange value={range} onChange={setRange} />
      </div>

      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <Loading rows={6} />
      ) : (
        <div className={cx("space-y-4", loading && "opacity-60 transition-opacity")} aria-busy={loading || undefined}>
          {error && <Notice tone="error">{error}</Notice>}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Sales" value={rs(data.profit.revenue)} hint="Delivered orders" />
            <Stat label={data.profit.profit < 0 ? "Loss" : "Profit"} value={rs(Math.abs(data.profit.profit))} hint="After all costs" />
            <Stat label="Delivered" value={data.profit.deliveredOrders} />
            <Stat label="Returned" value={data.profit.returnedOrders} />
          </div>

          <ProfitCard p={data.profit} />

          <Card title="Best sellers" pad={false}>
            {data.bestSellers.length === 0 ? (
              <div className="p-4">
                <Empty>Your best sellers will appear here once orders in these dates are delivered.</Empty>
              </div>
            ) : (
              <DataTable
                rows={data.bestSellers}
                keyOf={(r) => r.sku}
                cols={[
                  { head: "Piece", cell: (r) => <span className="break-words">{r.title}</span> },
                  { head: "SKU", cell: (r) => <span className="tnum text-ink-muted">{r.sku}</span> },
                  { head: "Sold", num: true, cell: (r) => <WithBar value={r.qty} max={bestMax}>{r.qty}</WithBar> },
                  { head: "Revenue", num: true, cell: (r) => rs(r.revenue) },
                ]}
              />
            )}
          </Card>

          <Card title="Cities" pad={false}>
            {data.cities.length === 0 ? (
              <div className="p-4">
                <Empty>Cities will appear here once orders are placed in these dates.</Empty>
              </div>
            ) : (
              <DataTable
                rows={data.cities}
                keyOf={(r) => r.city}
                cols={[
                  { head: "City", cell: (r) => r.city },
                  { head: "Orders", num: true, cell: (r) => <WithBar value={r.orders} max={cityMax}>{r.orders}</WithBar> },
                  { head: "Delivered", num: true, cell: (r) => `${r.delivered} (${pct(r.delivered, r.orders)})` },
                  { head: "Returned", num: true, cell: (r) => <span className={r.returned > 0 ? "text-error" : undefined}>{`${r.returned} (${pct(r.returned, r.orders)})`}</span> },
                ]}
              />
            )}
          </Card>

          <Card title="Campaigns" pad={false}>
            {data.campaigns.length === 0 ? (
              <div className="p-4">
                <Empty>Campaigns will appear here once orders are placed in these dates. Tag your ad links with utm_campaign to see each one.</Empty>
              </div>
            ) : (
              <DataTable
                rows={data.campaigns}
                keyOf={(r) => r.campaign}
                cols={[
                  {
                    head: "Campaign",
                    cell: (r) => (
                      <span className="break-words">
                        {r.campaign}
                        {r.source && <span className="ml-1.5 text-sm font-normal text-ink-muted">{r.source}</span>}
                      </span>
                    ),
                  },
                  { head: "Orders", num: true, cell: (r) => r.orders },
                  { head: "Delivered", num: true, cell: (r) => r.delivered },
                  { head: "Revenue", num: true, cell: (r) => <WithBar value={r.revenue} max={campMax} tone="success">{rs(r.revenue)}</WithBar> },
                  { head: "Ad spend", num: true, cell: (r) => <WithBar value={r.spend} max={campMax} tone="sona">{rs(r.spend)}</WithBar> },
                  {
                    head: "What is left",
                    num: true,
                    cell: (r) => <span className={cx("font-semibold", r.revenue - r.spend < 0 ? "text-error" : "text-success")}>{r.revenue - r.spend < 0 ? `Minus ${rs(r.spend - r.revenue)}` : rs(r.revenue - r.spend)}</span>,
                  },
                ]}
              />
            )}
            <p className="border-t border-line px-4 py-3 text-sm text-ink-muted">What is left is delivered revenue minus ad spend, before product and delivery costs.</p>
          </Card>

          <Card title="Coupons" pad={false}>
            {data.coupons.length === 0 ? (
              <div className="p-4">
                <Empty action={<Link href="/admin/coupons" className="font-semibold text-raat underline underline-offset-4">Go to coupons</Link>}>Coupons used in these dates will appear here.</Empty>
              </div>
            ) : (
              <DataTable
                rows={data.coupons}
                keyOf={(r) => r.code}
                cols={[
                  { head: "Code", cell: (r) => <span className="tnum">{r.code}</span> },
                  { head: "Orders", num: true, cell: (r) => <WithBar value={r.orders} max={couponMax}>{r.orders}</WithBar> },
                  { head: "Delivered", num: true, cell: (r) => r.delivered },
                  { head: "Revenue", num: true, cell: (r) => rs(r.revenue) },
                ]}
              />
            )}
          </Card>

          <Card title="Returns" pad={false}>
            {data.returns.length === 0 ? (
              <div className="p-4">
                <Empty>No parcels came back in these dates. Returned orders will appear here.</Empty>
              </div>
            ) : (
              <DataTable
                rows={data.returns}
                keyOf={(r) => r.id}
                cols={[
                  {
                    head: "Order",
                    cell: (r) => (
                      <Link href={`/admin/orders/${r.id}`} className="tnum inline-flex min-h-11 items-center font-semibold text-raat underline underline-offset-4">
                        {r.number}
                      </Link>
                    ),
                  },
                  { head: "City", cell: (r) => r.city },
                  { head: "Returned on", cell: (r) => pkDate(r.returnedAt) },
                  { head: "Order total", num: true, cell: (r) => rs(r.total) },
                ]}
              />
            )}
          </Card>
        </div>
      )}

      <div className="mt-4">
        <AdSpendCard onChanged={reload} />
      </div>
    </>
  );
}
