"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Field";
import { rs } from "@/lib/format";
import { qs, useDebounced, useLoad } from "@/lib/admin/hooks";
import type { ProductRow, StockRow } from "@/lib/admin/types";
import { Badge, Empty, ListState, Thumb } from "./ui";

/** Search the catalogue and pick a product. Stays open so several can be added. */
export function ProductPicker({ open, onClose, onPick, title = "Choose a piece", exclude = [] }: { open: boolean; onClose: () => void; onPick: (p: ProductRow) => void; title?: string; exclude?: string[] }) {
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const { data, loading, error, reload } = useLoad<{ products: ProductRow[] }>(open ? `/admin/catalog/products${qs({ q: dq, perPage: 30 })}` : null);
  const rows = (data?.products ?? []).filter((p) => !exclude.includes(p.id));
  return (
    <Dialog open={open} onClose={onClose} title={title} side="bottom">
      <Input label="Search by name or SKU" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. jhumka" autoComplete="off" />
      <div className="mt-4">
        <ListState loading={loading} error={error} onRetry={reload} hasData={!!data} isEmpty={rows.length === 0} empty={<Empty>No pieces match. Try a shorter word.</Empty>}>
          <ul className="divide-y divide-line">
            {rows.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2.5">
                <Thumb src={p.image} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{p.title}</p>
                  <p className="tnum text-sm text-ink-muted">
                    {rs(p.priceMin)} · {p.available} available {p.status !== "published" && <Badge className="ml-1">{p.status}</Badge>}
                  </p>
                </div>
                <Button variant="secondary" onClick={() => onPick(p)}>
                  Add
                </Button>
              </li>
            ))}
          </ul>
        </ListState>
      </div>
    </Dialog>
  );
}

/** Search variants (name or SKU) with what is available right now, and pick one. */
export function VariantPicker({ open, onClose, onPick, title = "Add a piece" }: { open: boolean; onClose: () => void; onPick: (v: StockRow) => void; title?: string }) {
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const { data, loading, error, reload } = useLoad<{ variants: StockRow[] }>(open ? `/admin/catalog/stock${qs({ q: dq })}` : null);
  const rows = data?.variants ?? [];
  return (
    <Dialog open={open} onClose={onClose} title={title} side="bottom">
      <Input label="Search by name or SKU" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. jhumka or DS-" autoComplete="off" />
      <div className="mt-4">
        <ListState loading={loading} error={error} onRetry={reload} hasData={!!data} isEmpty={rows.length === 0} empty={<Empty>No pieces match. Try a shorter word.</Empty>}>
          <ul className="divide-y divide-line">
            {rows.map((v) => (
              <li key={v.id} className="flex items-center gap-3 py-2.5">
                <Thumb src={v.image} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{v.title}</p>
                  <p className="tnum truncate text-sm text-ink-muted">
                    {v.label ? `${v.label} · ` : ""}
                    {v.sku} · {v.madeToOrder ? "Made to order" : `${v.available} available`}
                  </p>
                </div>
                <Button variant="secondary" disabled={!v.madeToOrder && v.available < 1} onClick={() => onPick(v)}>
                  {!v.madeToOrder && v.available < 1 ? "Sold out" : "Add"}
                </Button>
              </li>
            ))}
          </ul>
        </ListState>
      </div>
    </Dialog>
  );
}
