"use client";

import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { VariantPicker } from "@/components/admin/Pickers";
import { Thumb } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice, Select, Textarea } from "@/components/ui/Field";
import { call } from "@/lib/client";
import { formatPkMobile, normalizePkMobile, rs } from "@/lib/format";
import { useAction, useLoad } from "@/lib/admin/hooks";
import type { City, Order, StockRow } from "@/lib/admin/types";

interface EditLine {
  /** Row identity: the order item's id, or "new:<variant>" for a piece being added. */
  key: string;
  /** Set for pieces already on the order, so two items of one variant stay apart. */
  itemId?: string;
  variantId: string;
  title: string;
  label: string;
  sku: string;
  image: string;
  unitPrice: number | null;
  qty: number;
}

/** Change pieces before dispatch. The server corrects totals and stock. */
export function EditItemsDialog({ order, open, onClose, onSaved }: { order: Order; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [lines, setLines] = useState<EditLine[]>(() =>
    order.items.map((i) => ({ key: String(i._id), itemId: String(i._id), variantId: String(i.variantId), title: i.title, label: i.variantLabel, sku: i.sku, image: i.image, unitPrice: i.unitPrice, qty: i.qty })),
  );
  const [picker, setPicker] = useState(false);
  const act = useAction();

  function add(v: StockRow) {
    setPicker(false);
    setLines((ls) => (ls.some((l) => l.variantId === v.id) ? ls.map((l, i) => (i === ls.findIndex((x) => x.variantId === v.id) ? { ...l, qty: l.qty + 1 } : l)) : [...ls, { key: `new:${v.id}`, variantId: v.id, title: v.title, label: v.label, sku: v.sku, image: v.image, unitPrice: null, qty: 1 }]));
  }

  async function save() {
    const r = await act.run("save", () => call(`/admin/orders/${order._id}/items`, { method: "PUT", body: { items: lines.map((l) => ({ variantId: l.variantId, qty: l.qty, ...(l.itemId ? { itemId: l.itemId } : {}) })), version: order.version } }));
    if (r) onSaved();
  }

  const setQty = (id: string, d: number) => setLines((ls) => ls.map((l) => (l.key === id ? { ...l, qty: Math.max(1, Math.min(50, l.qty + d)) } : l)));

  return (
    <>
      <Dialog
        open={open && !picker}
        onClose={onClose}
        title="Edit pieces"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={onClose} disabled={act.busy !== null}>
              Keep as it is
            </Button>
            <Button onClick={() => void save()} loading={act.busy === "save"} loadingText="Saving…" disabled={lines.length === 0}>
              Save changes
            </Button>
          </div>
        }
      >
        <p className="mb-3 text-sm text-ink-muted">Totals, delivery and reserved stock are corrected when you save. The customer is not messaged.</p>
        {lines.length === 0 ? (
          <Notice tone="warning">An order needs at least one piece. To remove everything, cancel the order instead.</Notice>
        ) : (
          <ul className="divide-y divide-line">
            {lines.map((l) => (
              <li key={l.key} className="flex flex-wrap items-center gap-3 py-3">
                <Thumb src={l.image} size={40} />
                <div className="min-w-0 flex-1 basis-36">
                  <p className="truncate font-semibold">{l.title}</p>
                  <p className="tnum truncate text-sm text-ink-muted">
                    {l.label ? `${l.label} · ` : ""}
                    {l.sku}
                    {l.unitPrice !== null ? ` · ${rs(l.unitPrice)}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="secondary" className="size-11 px-0" aria-label={`One less of ${l.title}`} disabled={l.qty <= 1} onClick={() => setQty(l.key, -1)}>
                    −
                  </Button>
                  <span className="tnum w-8 text-center font-semibold">{l.qty}</span>
                  <Button variant="secondary" className="size-11 px-0" aria-label={`One more of ${l.title}`} onClick={() => setQty(l.key, 1)}>
                    +
                  </Button>
                  <Button variant="ghost" className="min-h-11 px-3 text-sm" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                    Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Button variant="secondary" className="mt-3" onClick={() => setPicker(true)}>
          Add a piece
        </Button>
        {act.error && <Notice tone="error" className="mt-3">{act.error}</Notice>}
      </Dialog>
      <VariantPicker open={open && picker} onClose={() => setPicker(false)} onPick={add} />
    </>
  );
}

/** Change the name, phone or address before dispatch. A new city updates the delivery fee. */
export function EditCustomerDialog({ order, open, onClose, onSaved }: { order: Order; open: boolean; onClose: () => void; onSaved: () => void }) {
  const c = order.customer;
  const cities = useLoad<{ cities: City[] }>(open ? "/admin/cities" : null);
  const [name, setName] = useState(c.name);
  const [phone, setPhone] = useState(formatPkMobile(c.phone));
  const [email, setEmail] = useState(c.email);
  const [cityId, setCityId] = useState(c.cityId ? String(c.cityId) : "");
  const [address, setAddress] = useState(c.address);
  const [landmark, setLandmark] = useState(c.landmark);
  const [note, setNote] = useState(c.note);
  const [local, setLocal] = useState<Record<string, string>>({});
  const act = useAction();

  async function save(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (name.trim().length < 2) errs.name = "Enter the customer's name.";
    if (!normalizePkMobile(phone)) errs.phone = "Enter a Pakistani mobile number like 0300 1234567.";
    if (address.trim().length < 5) errs.address = "Enter the full address.";
    setLocal(errs);
    if (Object.keys(errs).length) return;
    const r = await act.run("save", () =>
      call(`/admin/orders/${order._id}/customer`, {
        method: "PUT",
        body: { name: name.trim(), phone: phone.trim(), email: email.trim(), address: address.trim(), landmark: landmark.trim(), note: note.trim(), ...(cityId ? { cityId } : {}) },
      }),
    );
    if (r) onSaved();
  }

  const f = (k: string) => local[k] ?? act.fields[k] ?? null;

  return (
    <Dialog open={open} onClose={onClose} title="Edit customer details">
      <form onSubmit={save} noValidate className="space-y-4">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} error={f("name")} />
        <Input label="Mobile number" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={f("phone")} />
        <Input label="Email" optional type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={f("email")} />
        <Select label="City" value={cityId} onChange={(e) => setCityId(e.target.value)} error={f("cityId") ?? cities.error} hint="Changing the city updates the delivery fee and the total." disabled={!cities.data}>
          {!cityId && <option value="">{c.city}</option>}
          {(cities.data?.cities ?? []).filter((x) => x.active || x.id === cityId).map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </Select>
        <Textarea label="Address" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} error={f("address")} />
        <Input label="Nearby landmark" optional value={landmark} onChange={(e) => setLandmark(e.target.value)} error={f("landmark")} />
        <Input label="Note from the customer" optional value={note} onChange={(e) => setNote(e.target.value)} error={f("note")} />
        {act.error && <Notice tone="error">{act.error}</Notice>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={act.busy !== null}>
            Keep as it is
          </Button>
          <Button type="submit" loading={act.busy === "save"} loadingText="Saving…">
            Save changes
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** A dialog that asks for one line of text before a serious step (cancel, reject payment). */
export function ReasonDialog({
  open,
  onClose,
  title,
  label,
  hint,
  confirmLabel,
  required,
  loading,
  error,
  onConfirm,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  label: string;
  hint?: string;
  confirmLabel: string;
  required?: boolean;
  loading?: boolean;
  error?: string | null;
  onConfirm: (reason: string) => void;
  children?: ReactNode;
}) {
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const missing = !!required && reason.trim().length < 3;
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (!missing) onConfirm(reason.trim());
        }}
      >
        {children}
        <Textarea label={label} rows={2} maxLength={300} optional={!required} hint={hint} value={reason} onChange={(e) => setReason(e.target.value)} error={touched && missing ? "Please write a few words." : null} />
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Keep as it is
          </Button>
          <Button type="submit" variant="danger" loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
