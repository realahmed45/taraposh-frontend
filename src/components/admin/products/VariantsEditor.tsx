"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice } from "@/components/ui/Field";
import { Badge, Check, Confirm } from "@/components/admin/ui";
import { call, errorMessage } from "@/lib/client";
import { newId } from "@/lib/format";
import { toInt } from "@/lib/admin/hooks";
import type { Attribute } from "@/lib/admin/types";
import { emptyVariant } from "./helpers";
import type { VariantDraft } from "./helpers";

interface Generated {
  options: Record<string, string>;
  label: string;
  sku: string;
  price: number;
}

/** Sizes, colours and so on: each variant has its own SKU, price and stock. */
export function VariantsEditor({
  variants,
  setVariants,
  errors,
  attributes,
  madeToOrder = false,
}: {
  variants: VariantDraft[];
  setVariants: (fn: (prev: VariantDraft[]) => VariantDraft[]) => void;
  errors: Record<string, string>;
  attributes: Attribute[];
  /** Made-to-order pieces don't count stock, so the stock fields are left out. */
  madeToOrder?: boolean;
}) {
  const [remove, setRemove] = useState<VariantDraft | null>(null);
  const [genOpen, setGenOpen] = useState(false);
  const axes = attributes.filter((a) => a.variantAxis && a.options.some((o) => !o.hidden));

  const set = (uid: string, p: Partial<VariantDraft>) => setVariants((list) => list.map((v) => (v.uid === uid ? { ...v, ...p } : v)));
  const drop = (uid: string) => setVariants((list) => list.filter((v) => v.uid !== uid));

  function addGenerated(list: Generated[]): number {
    const have = new Set(variants.map((v) => v.sku.trim().toUpperCase()).filter(Boolean));
    const fresh = list.filter((g) => !have.has(g.sku.toUpperCase()));
    if (!fresh.length) return 0;
    setVariants((prev) => {
      // A single untouched starter row makes way for the generated ones.
      const base = prev.length === 1 && !prev[0]?._id && !prev[0]?.sku.trim() && !prev[0]?.price.trim() ? [] : prev;
      return [...base, ...fresh.map((g) => ({ ...emptyVariant(), uid: newId(8), sku: g.sku, label: g.label, options: g.options, price: g.price ? String(g.price) : "" }))];
    });
    return fresh.length;
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {variants.map((v, i) => {
          const e = (f: string) => errors[`variants.${i}.${f}`] ?? null;
          const saved = !!v._id;
          return (
            <li key={v.uid} className="rounded-lg border border-line p-3 sm:p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <p className="font-semibold">{v.label || v.sku || `Variant ${i + 1}`}</p>
                  {!saved && <Badge tone="warning">New</Badge>}
                </div>
                {variants.length > 1 && (
                  <Button variant="ghost" className="text-error" onClick={() => (saved ? setRemove(v) : drop(v.uid))}>
                    Remove
                  </Button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Input label="SKU" value={v.sku} onChange={(ev) => set(v.uid, { sku: ev.target.value.toUpperCase() })} error={e("sku")} hint="Letters, numbers, - and _" maxLength={40} autoCapitalize="characters" autoComplete="off" />
                <Input label="Variant name" optional value={v.label} onChange={(ev) => set(v.uid, { label: ev.target.value })} error={e("label")} hint="e.g. Green / 2.6. Leave empty for a piece with one option." maxLength={100} />
                <Input label="Price (Rs)" inputMode="numeric" className="tnum" value={v.price} onChange={(ev) => set(v.uid, { price: ev.target.value })} error={e("price")} />
                <Input label="Compare-at price (Rs)" optional inputMode="numeric" className="tnum" value={v.compareAtPrice} onChange={(ev) => set(v.uid, { compareAtPrice: ev.target.value })} error={e("compareAtPrice")} hint="Only if it was genuinely charged before." />
                <Input label="Unit cost (Rs)" optional inputMode="numeric" className="tnum" value={v.unitCost} onChange={(ev) => set(v.uid, { unitCost: ev.target.value })} error={e("unitCost")} hint="What you pay the vendor. Used for profit." />
                <Input label="Vendor SKU" optional value={v.vendorSku} onChange={(ev) => set(v.uid, { vendorSku: ev.target.value })} error={e("vendorSku")} maxLength={60} />
                {!madeToOrder && <Input label="Low-stock level" optional inputMode="numeric" className="tnum" value={v.lowStockLevel} onChange={(ev) => set(v.uid, { lowStockLevel: ev.target.value })} error={e("lowStockLevel")} hint="You are alerted at or under this number." />}
                {!saved && !madeToOrder && <Input label="Opening stock" optional inputMode="numeric" className="tnum" value={v.initialStock} onChange={(ev) => set(v.uid, { initialStock: ev.target.value })} error={e("initialStock")} hint="How many you have right now." />}
              </div>
              {madeToOrder && <p className="mt-3 text-sm text-ink-muted">Made to order: stock isn&apos;t counted for this variant.</p>}
              {saved && !madeToOrder && (
                <p className="tnum mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-muted">
                  <span>On hand {v.onHand ?? 0}</span>
                  <span>Reserved {v.reserved ?? 0}</span>
                  <span>Available {v.available ?? 0}</span>
                  <Link href={`/admin/stock?q=${encodeURIComponent(v.sku)}`} className="inline-flex min-h-11 items-center font-semibold text-raat underline underline-offset-4">
                    Update stock
                  </Link>
                </p>
              )}
            </li>
          );
        })}
      </ul>

      {errors.variants && <Notice tone="error">{errors.variants}</Notice>}

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setVariants((list) => [...list, emptyVariant()])} disabled={variants.length >= 100}>
          Add a variant
        </Button>
        {axes.length > 0 && (
          <Button variant="secondary" onClick={() => setGenOpen(true)} disabled={variants.length >= 100}>
            Generate variants
          </Button>
        )}
      </div>

      <Confirm
        open={!!remove}
        onClose={() => setRemove(null)}
        onConfirm={() => {
          if (remove) drop(remove.uid);
          setRemove(null);
        }}
        title={`Remove ${remove?.label || remove?.sku || "this variant"}?`}
        confirmLabel="Remove variant"
      >
        <p>When you save, this variant is archived: it leaves the shop and the stock screen, and past orders keep their record of it. Its SKU can&apos;t be used again.</p>
        {(remove?.reserved ?? 0) > 0 && <Notice tone="warning">{remove?.reserved} of these are reserved for open orders. Finish those orders first if you can.</Notice>}
      </Confirm>

      {genOpen && <Generator axes={axes} room={100 - variants.length} onClose={() => setGenOpen(false)} onAdd={addGenerated} />}
    </div>
  );
}

function Generator({ axes, room, onClose, onAdd }: { axes: Attribute[]; room: number; onClose: () => void; onAdd: (list: Generated[]) => number }) {
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [prefix, setPrefix] = useState("DS");
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chosen = Object.values(picked).filter((l) => l.length);
  const count = chosen.length ? chosen.reduce((n, l) => n * l.length, 1) : 0;

  async function generate() {
    setError(null);
    const p = price.trim() ? toInt(price) : 0;
    if (p === null || p < 0) return setError("Price must be a whole number of rupees, like 1450.");
    if (!count) return setError("Tick at least one option.");
    if (count > room) return setError(`That makes ${count} variants, but only ${room} more fit. Tick fewer options.`);
    if (!/^[A-Za-z0-9_-]{0,20}$/.test(prefix.trim())) return setError("The SKU start can use letters, numbers, - and _ only.");
    setBusy(true);
    try {
      const r = await call<{ variants: Generated[] }>("/admin/catalog/products/variants/generate", { method: "POST", body: { axes: picked, skuPrefix: prefix.trim() || "DS", price: p } });
      const added = onAdd(r.variants);
      if (!added) setError("All of those variants are already on this piece.");
      else onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Generate variants"
      side="bottom"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="tnum text-sm text-ink-muted">{count ? `${count} variant${count === 1 ? "" : "s"}` : "Nothing ticked yet"}</p>
          <Button onClick={() => void generate()} loading={busy} disabled={!count}>
            Add these variants
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <p className="text-sm text-ink-muted">Tick the options this piece comes in. We make one variant for every combination. You can edit each one afterwards.</p>
        {axes.map((a) => (
          <fieldset key={a.id}>
            <legend className="mb-1 text-sm font-semibold">{a.name}</legend>
            <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
              {a.options
                .filter((o) => !o.hidden)
                .map((o) => (
                  <Check
                    key={o.id}
                    label={
                      <span className="flex items-center gap-2">
                        {o.swatch && <span aria-hidden="true" className="inline-block size-4 rounded-full border border-line" style={{ backgroundColor: o.swatch }} />}
                        {o.name}
                      </span>
                    }
                    checked={(picked[a.key] ?? []).includes(o.slug)}
                    onChange={(on) => setPicked((p) => ({ ...p, [a.key]: on ? [...(p[a.key] ?? []), o.slug] : (p[a.key] ?? []).filter((s) => s !== o.slug) }))}
                  />
                ))}
            </div>
          </fieldset>
        ))}
        <div className="grid grid-cols-2 gap-3">
          <Input label="SKUs start with" value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} maxLength={20} autoComplete="off" />
          <Input label="Price for all (Rs)" optional inputMode="numeric" className="tnum" value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Dialog>
  );
}
