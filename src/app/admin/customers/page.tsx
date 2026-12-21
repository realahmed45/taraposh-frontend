"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { Badge, Check, Empty, ListState, Loading, PageHeader, Pager } from "@/components/admin/ui";
import { formatPkMobile, pkDate, rs } from "@/lib/format";
import { qs, useLoad } from "@/lib/admin/hooks";
import { useAdmin } from "@/lib/admin/session";

interface CustomerRow {
  id: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  ordersCount: number;
  deliveredCount: number;
  returnedCount: number;
  cancelledCount: number;
  totalSpent: number;
  blocked: boolean;
  lastOrderAt?: string;
}

function CustomersList() {
  const user = useAdmin();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const blocked = params.get("blocked") === "1";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [text, setText] = useState(q);

  const { data, loading, error, reload } = useLoad<{ customers: CustomerRow[]; total: number; pages: number }>(`/admin/customers${qs({ q, blocked: blocked ? "1" : "", page })}`);

  function go(next: { q?: string; blocked?: boolean; page?: number }) {
    router.replace(`${pathname}${qs({ q: next.q ?? q, blocked: (next.blocked ?? blocked) ? "1" : "", page: next.page && next.page > 1 ? next.page : "" })}`);
  }

  function search(e: FormEvent) {
    e.preventDefault();
    go({ q: text.trim(), page: 1 });
  }

  const rows = data?.customers ?? [];

  return (
    <>
      <PageHeader
        title="Customers"
        sub={data ? `${data.total} ${data.total === 1 ? "customer" : "customers"}` : undefined}
        actions={
          user.role === "owner" ? (
            <a href="/api/admin/customers/export.csv" download className="inline-flex min-h-11 items-center justify-center rounded-md border border-raat/30 bg-white px-5 text-[15px] font-semibold text-raat hover:border-raat">
              Export all (CSV)
            </a>
          ) : undefined
        }
      />

      <form onSubmit={search} className="mb-3 flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Input label="Search by name or phone" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Ayesha or 0300 1234567" autoComplete="off" />
        </div>
        <Button type="submit" variant="night" className="min-h-12">
          Search
        </Button>
      </form>
      <div className="mb-4 flex flex-wrap items-center gap-x-4">
        <Check label="Blocked only" checked={blocked} onChange={(v) => go({ blocked: v, page: 1 })} />
        {(q || blocked) && (
          <Button
            variant="ghost"
            size="sm"
            className="min-h-11"
            onClick={() => {
              setText("");
              router.replace(pathname);
            }}
          >
            Clear filters
          </Button>
        )}
      </div>

      <ListState
        loading={loading}
        error={error}
        onRetry={reload}
        hasData={!!data}
        isEmpty={rows.length === 0}
        empty={
          q || blocked ? (
            <Empty>No customers match. Try a different name, or the full phone number.</Empty>
          ) : (
            <Empty action={<Link href="/admin/orders" className="font-semibold text-raat underline underline-offset-4">Go to orders</Link>}>
              Everyone who orders will appear here, with their history and delivery record.
            </Empty>
          )
        }
      >
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
          {rows.map((c) => (
            <li key={c.id}>
              <Link href={`/admin/customers/${c.id}`} className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 hover:bg-chaandi/50">
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-semibold">{c.name || "No name"}</span>
                    {c.blocked && <Badge tone="error">Blocked</Badge>}
                  </span>
                  <span className="tnum block truncate text-sm text-ink-muted">
                    {formatPkMobile(c.phone)}
                    {c.city ? ` · ${c.city}` : ""}
                  </span>
                  <span className="tnum block text-sm text-ink-muted">
                    {c.ordersCount} {c.ordersCount === 1 ? "order" : "orders"} · {c.deliveredCount} delivered
                    {c.returnedCount > 0 ? ` · ${c.returnedCount} returned` : ""}
                    {c.lastOrderAt ? ` · last ${pkDate(c.lastOrderAt)}` : ""}
                  </span>
                </span>
                <span className="tnum shrink-0 text-right font-semibold">{rs(c.totalSpent)}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Pager page={page} pages={data?.pages ?? 1} onPage={(p) => go({ page: p })} />
      </ListState>
    </>
  );
}

export default function CustomersPage() {
  return (
    <Suspense fallback={<Loading />}>
      <CustomersList />
    </Suspense>
  );
}
