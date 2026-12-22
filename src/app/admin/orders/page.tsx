"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import type { FormEvent } from "react";
import { Chips, Confirm, Empty, ListState, PageHeader, Pager, PaymentBadge, StatusBadge, Thumb, Badge } from "@/components/admin/ui";
import { Button, ButtonLink, buttonClass } from "@/components/ui/Button";
import { Input, Notice, Select } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { call } from "@/lib/client";
import { formatPkMobile, pkDate, rs } from "@/lib/format";
import { qs, useAction, useLoad } from "@/lib/admin/hooks";
import { METHOD_LABEL, SOURCE_LABEL, STATUS_LABEL } from "@/lib/admin/labels";
import type { OrderStatus } from "@/lib/admin/labels";
import type { OrderRow } from "@/lib/admin/types";

const FILTERS: { value: string; label: string; status?: string; payment?: string }[] = [
  { value: "all", label: "All" },
  { value: "waiting", label: "Waiting", status: "pending_confirmation" },
  { value: "to_pack", label: "To pack", status: "confirmed,packed" },
  { value: "payments", label: "Payments to check", payment: "awaiting_verification" },
  { value: "on_the_way", label: "On the way", status: "dispatched,out_for_delivery" },
  { value: "delivered", label: "Delivered", status: "delivered" },
  { value: "returns", label: "Returns", status: "returning,returned" },
  { value: "cancelled", label: "Cancelled", status: "cancelled" },
  { value: "refunds", label: "Refunds due", payment: "refund_due" },
];

type BulkTo = "packed" | "out_for_delivery" | "delivered" | "returning" | "returned" | "cancelled";
const BULK: BulkTo[] = ["packed", "out_for_delivery", "delivered", "returning", "returned", "cancelled"];

function OrdersList() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const toast = useToast();
  const q = params.get("q") ?? "";
  const status = params.get("status") ?? "";
  const payment = params.get("payment") ?? "";
  const method = params.get("method") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);

  const [search, setSearch] = useState(q);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkTo, setBulkTo] = useState<BulkTo>("out_for_delivery");
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [bulkErrors, setBulkErrors] = useState<string[]>([]);
  const act = useAction();

  const { data, error, loading, reload } = useLoad<{ orders: OrderRow[]; total: number; page: number; pages: number }>(`/admin/orders${qs({ q, status, payment, method, page, perPage: 30 })}`);

  function go(next: Record<string, string | number | null>) {
    const merged: Record<string, string | number | null> = { q, status, payment, method, page: null, ...next };
    setSelected([]);
    router.push(`${pathname}${qs(merged)}`);
  }

  const current = FILTERS.find((f) => (f.status ?? "") === status && (f.payment ?? "") === payment)?.value ?? "custom";
  const chips = current === "custom" ? [...FILTERS, { value: "custom", label: "Filtered" }] : FILTERS;

  function onSearch(e: FormEvent) {
    e.preventDefault();
    go({ q: search.trim() });
  }

  async function runBulk() {
    const r = await act.run("bulk", () => call<{ results: { id: string; ok: boolean; error?: string }[] }>("/admin/orders/bulk", { body: { ids: selected, to: bulkTo } }));
    if (!r) return;
    setConfirmBulk(false);
    const failed = r.results.filter((x) => !x.ok);
    const done = r.results.length - failed.length;
    const numberOf = (id: string) => data?.orders.find((o) => o.id === id)?.number ?? id;
    setBulkErrors(failed.map((f) => `${numberOf(f.id)}: ${f.error ?? "It didn't work."}`));
    if (done) toast(`${done} order${done === 1 ? "" : "s"} marked ${STATUS_LABEL[bulkTo].toLowerCase()}`);
    if (failed.length && !done) toast("None of those orders could be changed", "error");
    setSelected([]);
    reload();
  }

  const orders = data?.orders ?? [];
  const allSelected = orders.length > 0 && orders.every((o) => selected.includes(o.id));

  return (
    <>
      <PageHeader
        title="Orders"
        sub={data ? `${data.total} order${data.total === 1 ? "" : "s"}` : undefined}
        actions={
          <>
            {/* The file holds exactly the orders this search and filter show (every page of them). */}
            <a href={`/api/admin/orders/export.csv${qs({ q, status, payment, method })}`} download className={buttonClass("secondary")}>
              {q || status || payment || method ? "Download these as CSV" : "Download CSV"}
            </a>
            <ButtonLink href="/admin/orders/call-list" variant="secondary">
              Call these
            </ButtonLink>
            <ButtonLink href="/admin/orders/new">New order</ButtonLink>
          </>
        }
      />

      <form onSubmit={onSearch} role="search" className="mb-3 flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Input label="Search by order number, phone or name" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="DS-7K4M2Q, 0300 1234567 or Ayesha" autoComplete="off" />
        </div>
        <Button type="submit" variant="night" className="min-h-12">
          Search
        </Button>
      </form>

      <Chips
        label="Filter orders"
        value={current}
        options={chips}
        onChange={(v) => {
          const f = FILTERS.find((x) => x.value === v);
          if (f) go({ status: f.status ?? null, payment: f.payment ?? null });
        }}
      />
      <div className="mt-3 max-w-xs">
        <Select label="Payment method" value={method} onChange={(e) => go({ method: e.target.value || null })}>
          <option value="">Any method</option>
          {Object.entries(METHOD_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>
      {q && (
        <p className="mt-3 text-sm text-ink-muted">
          Showing results for “{q}”.{" "}
          <button type="button" className="min-h-11 font-semibold text-raat underline underline-offset-2" onClick={() => { setSearch(""); go({ q: null }); }}>
            Clear search
          </button>
        </p>
      )}

      {bulkErrors.length > 0 && (
        <Notice tone="warning" title="Some orders were not changed" className="mt-4">
          <ul className="list-disc pl-5">
            {bulkErrors.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <Button variant="ghost" size="sm" className="mt-2 min-h-11" onClick={() => setBulkErrors([])}>
            Hide
          </Button>
        </Notice>
      )}

      <div className="mt-4">
        <ListState
          loading={loading}
          error={error}
          onRetry={reload}
          hasData={!!data}
          isEmpty={orders.length === 0}
          rows={6}
          empty={
            q || status || payment || method ? (
              <Empty action={<Button variant="secondary" onClick={() => { setSearch(""); router.push(pathname); }}>Show all orders</Button>}>No orders match this search or filter.</Empty>
            ) : (
              <Empty action={<ButtonLink href="/admin/orders/new">Add an order by hand</ButtonLink>}>Orders from the shop will be listed here as they arrive. Sold something on Instagram or WhatsApp? Add it by hand.</Empty>
            )
          }
        >
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
              <input type="checkbox" className="size-5 accent-raat" checked={allSelected} onChange={(e) => setSelected(e.target.checked ? orders.map((o) => o.id) : [])} />
              Select all on this page
            </label>
          </div>
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
            {orders.map((o) => (
              <li key={o.id} className="flex items-stretch">
                <label className="flex w-12 shrink-0 cursor-pointer items-center justify-center">
                  <span className="sr-only">Select order {o.number}</span>
                  <input type="checkbox" className="size-5 accent-raat" checked={selected.includes(o.id)} onChange={(e) => setSelected((s) => (e.target.checked ? [...s, o.id] : s.filter((x) => x !== o.id)))} />
                </label>
                <Link href={`/admin/orders/${o.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-4 hover:bg-chaandi/50">
                  <Thumb src={o.firstImage} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="tnum font-semibold">{o.number}</span>
                      <StatusBadge status={o.orderStatus} />
                      {(o.paymentStatus === "awaiting_verification" || o.paymentStatus === "refund_due" || o.paymentStatus === "paid") && <PaymentBadge status={o.paymentStatus} />}
                      {o.callList?.added && o.orderStatus === "pending_confirmation" && <Badge tone="warning">Call</Badge>}
                      {o.isDemo && <Badge>Demo</Badge>}
                    </span>
                    <span className="mt-0.5 block truncate text-[15px]">
                      {o.customer.name} · {o.customer.city}
                    </span>
                    <span className="tnum block truncate text-sm text-ink-muted">
                      {formatPkMobile(o.customer.phone)} · {o.itemsCount} piece{o.itemsCount === 1 ? "" : "s"} · {pkDate(o.createdAt, true)}
                      {o.source !== "web" ? ` · ${SOURCE_LABEL[o.source] ?? o.source}` : ""}
                    </span>
                  </span>
                  <span className="tnum shrink-0 text-right font-semibold">{rs(o.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Pager page={data?.page ?? page} pages={data?.pages ?? 1} onPage={(p) => go({ page: p > 1 ? p : null })} />
        </ListState>
      </div>

      {selected.length > 0 && (
        <div className="no-print fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-20 border-t border-line bg-white px-4 py-3 shadow-[0_-8px_24px_rgba(20,33,58,0.12)] lg:bottom-0 lg:left-64">
          <div className="mx-auto flex max-w-6xl flex-wrap items-end gap-2">
            <p className="tnum w-full text-sm font-semibold sm:w-auto sm:pb-3">{selected.length} selected</p>
            <div className="min-w-0 flex-1">
              <Select label="Mark as" value={bulkTo} onChange={(e) => setBulkTo(e.target.value as BulkTo)}>
                {BULK.map((b) => (
                  <option key={b} value={b}>
                    {STATUS_LABEL[b as OrderStatus]}
                  </option>
                ))}
              </Select>
            </div>
            <Button className="min-h-12" onClick={() => { act.clear(); setConfirmBulk(true); }}>
              Apply
            </Button>
            <Button variant="ghost" className="min-h-12" onClick={() => setSelected([])}>
              Clear
            </Button>
          </div>
        </div>
      )}

      <Confirm
        open={confirmBulk}
        onClose={() => setConfirmBulk(false)}
        onConfirm={() => void runBulk()}
        title={`Mark ${selected.length} order${selected.length === 1 ? "" : "s"} ${STATUS_LABEL[bulkTo].toLowerCase()}?`}
        confirmLabel={`Mark ${STATUS_LABEL[bulkTo].toLowerCase()}`}
        loading={act.busy === "bulk"}
        danger={bulkTo === "cancelled" || bulkTo === "returned" || bulkTo === "returning"}
        error={act.error}
      >
        <p>Customers get the usual message for this step. Orders that can&apos;t take this step are left as they are and listed for you.</p>
        {bulkTo === "cancelled" && <p>Cancelling releases the reserved stock. This can&apos;t be undone.</p>}
      </Confirm>
    </>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<p role="status" className="text-ink-muted">Loading orders…</p>}>
      <OrdersList />
    </Suspense>
  );
}
