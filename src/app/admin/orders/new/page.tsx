"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { VariantPicker } from "@/components/admin/Pickers";
import { Card, ErrorState, Loading, PageHeader, Thumb, Toggle } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Input, Notice, Select, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { call } from "@/lib/client";
import { normalizePkMobile, rs } from "@/lib/format";
import { toInt, useAction, useLoad } from "@/lib/admin/hooks";
import { METHOD_LABEL } from "@/lib/admin/labels";
import type { AdminProduct, City, Order, StockRow } from "@/lib/admin/types";

interface Line {
  variantId: string;
  title: string;
  label: string;
  sku: string;
  image: string;
  available: number;
  /** Made after ordering: no stock limit. */
  madeToOrder?: boolean;
  price: number | null;
  qty: number;
}

export default function NewOrderPage() {
  const router = useRouter();
  const toast = useToast();
  const cities = useLoad<{ cities: City[] }>("/admin/cities");
  const act = useAction();

  const [lines, setLines] = useState<Line[]>([]);
  const [picker, setPicker] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [cityId, setCityId] = useState("");
  const [address, setAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [note, setNote] = useState("");
  const [method, setMethod] = useState("cod");
  const [source, setSource] = useState("instagram");
  const [preConfirmed, setPreConfirmed] = useState(true);
  const [coupon, setCoupon] = useState("");
  const [fee, setFee] = useState("");
  const [local, setLocal] = useState<Record<string, string>>({});

  function add(v: StockRow) {
    setPicker(false);
    if (lines.some((l) => l.variantId === v.id)) {
      setLines((ls) => ls.map((l) => (l.variantId === v.id ? { ...l, qty: Math.min(l.qty + 1, Math.max(1, l.available)) } : l)));
      return;
    }
    setLines((ls) => [...ls, { variantId: v.id, title: v.title, label: v.label, sku: v.sku, image: v.image, available: v.madeToOrder ? 50 : v.available, madeToOrder: !!v.madeToOrder, price: null, qty: 1 }]);
    // The stock list has no prices, so read this piece's price from its product.
    call<AdminProduct>(`/admin/catalog/products/${v.productId}`)
      .then((p) => {
        const price = p.variants.find((x) => x._id === v.id)?.price ?? null;
        setLines((ls) => ls.map((l) => (l.variantId === v.id ? { ...l, price } : l)));
      })
      .catch(() => undefined);
  }

  const subtotal = lines.reduce((s, l) => s + (l.price ?? 0) * l.qty, 0);
  const pricesKnown = lines.every((l) => l.price !== null);
  const city = cities.data?.cities.find((c) => c.id === cityId);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!lines.length) errs.items = "Add at least one piece.";
    if (name.trim().length < 2) errs.name = "Enter the customer's name.";
    if (!normalizePkMobile(phone)) errs.phone = "Enter a Pakistani mobile number like 0300 1234567.";
    if (!cityId) errs.cityId = "Choose the city.";
    if (address.trim().length < 5) errs.address = "Enter the full address.";
    const feeValue = fee.trim() === "" ? null : toInt(fee);
    if (fee.trim() !== "" && (feeValue === null || feeValue < 0 || feeValue > 5000)) errs.fee = "Enter a delivery fee between 0 and 5,000, or leave it empty.";
    setLocal(errs);
    if (Object.keys(errs).length) return;

    const r = await act.run("save", () =>
      call<{ order: Order }>("/admin/orders", {
        body: {
          items: lines.map((l) => ({ variantId: l.variantId, qty: l.qty })),
          paymentMethod: method,
          couponCode: coupon.trim() || null,
          source,
          preConfirmed,
          deliveryFeeOverride: feeValue,
          customer: { name: name.trim(), phone: phone.trim(), email: email.trim(), cityId, address: address.trim(), landmark: landmark.trim(), note: note.trim() },
        },
      }),
    );
    if (r) {
      toast(`Order ${r.order.number} saved`);
      router.push(`/admin/orders/${r.order._id}`);
    }
  }

  const f = (k: string) => local[k] ?? act.fields[`customer.${k}`] ?? act.fields[k] ?? null;

  return (
    <>
      <PageHeader title="New order" back="/admin/orders" backLabel="Orders" sub="For a sale made on Instagram, WhatsApp or the phone. Stock is reserved and totals are worked out for you." />
      <form onSubmit={submit} noValidate className="space-y-4">
        <Card title="Pieces" actions={<Button variant="secondary" onClick={() => setPicker(true)}>Add a piece</Button>}>
          {lines.length === 0 ? (
            <p className="text-ink-muted">No pieces yet. Tap “Add a piece” and search by name or SKU.</p>
          ) : (
            <ul className="divide-y divide-line">
              {lines.map((l) => (
                <li key={l.variantId} className="flex flex-wrap items-center gap-3 py-3">
                  <Thumb src={l.image} size={44} />
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="truncate font-semibold">{l.title}</p>
                    <p className="tnum truncate text-sm text-ink-muted">
                      {l.label ? `${l.label} · ` : ""}
                      {l.sku} · {l.madeToOrder ? "Made to order" : `${l.available} available`}{l.price !== null ? ` · ${rs(l.price)} each` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="secondary" className="size-11 px-0" aria-label={`One less of ${l.title}`} disabled={l.qty <= 1} onClick={() => setLines((ls) => ls.map((x) => (x.variantId === l.variantId ? { ...x, qty: x.qty - 1 } : x)))}>
                      −
                    </Button>
                    <span className="tnum w-8 text-center font-semibold" aria-label={`Quantity ${l.qty}`}>
                      {l.qty}
                    </span>
                    <Button variant="secondary" className="size-11 px-0" aria-label={`One more of ${l.title}`} disabled={l.qty >= Math.min(50, l.available)} onClick={() => setLines((ls) => ls.map((x) => (x.variantId === l.variantId ? { ...x, qty: x.qty + 1 } : x)))}>
                      +
                    </Button>
                    <Button variant="ghost" className="min-h-11 px-3 text-sm" onClick={() => setLines((ls) => ls.filter((x) => x.variantId !== l.variantId))}>
                      Remove
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {lines.length > 0 && pricesKnown && (
            <p className="tnum mt-3 border-t border-line pt-3 text-right text-[15px]">
              Pieces: <span className="font-semibold">{rs(subtotal)}</span>
              <span className="block text-sm text-ink-muted">Delivery and any discount are added when you save.</span>
            </p>
          )}
          {f("items") && <p role="alert" className="mt-2 text-sm text-error">{f("items")}</p>}
        </Card>

        <Card title="Customer">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} error={f("name")} />
            <Input label="Mobile number" type="tel" inputMode="tel" autoComplete="off" placeholder="0300 1234567" value={phone} onChange={(e) => setPhone(e.target.value)} error={f("phone")} />
            <Input label="Email" optional type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} error={f("email")} />
            {cities.error && !cities.data ? (
              <ErrorState message={cities.error} onRetry={cities.reload} />
            ) : !cities.data ? (
              <Loading rows={1} label="Loading cities" />
            ) : (
              <Select label="City" value={cityId} onChange={(e) => setCityId(e.target.value)} error={f("cityId")} hint={city ? `Delivery ${rs(city.deliveryFee)}${city.codAvailable ? "" : ". No cash on delivery here"}` : undefined}>
                <option value="">Choose a city</option>
                {cities.data.cities.filter((c) => c.active).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
            <div className="sm:col-span-2">
              <Textarea label="Address" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} error={f("address")} />
            </div>
            <Input label="Nearby landmark" optional value={landmark} onChange={(e) => setLandmark(e.target.value)} error={f("landmark")} />
            <Input label="Note from the customer" optional value={note} onChange={(e) => setNote(e.target.value)} error={f("note")} />
          </div>
        </Card>

        <Card title="Payment and source">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="How will they pay?" value={method} onChange={(e) => setMethod(e.target.value)} error={f("paymentMethod")}>
              {Object.entries(METHOD_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <Select label="Where did the sale come from?" value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="instagram">Instagram</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="admin">Phone or in person</option>
              <option value="other">Other</option>
            </Select>
            <Input label="Coupon code" optional autoCapitalize="characters" value={coupon} onChange={(e) => setCoupon(e.target.value)} error={f("couponCode")} />
            <Input label="Delivery fee for this order" optional inputMode="numeric" placeholder="Leave empty for the city's fee" value={fee} onChange={(e) => setFee(e.target.value)} error={f("fee") ?? f("deliveryFeeOverride")} />
          </div>
          <div className="mt-3">
            <Toggle label="Already confirmed with the customer" hint="On: the order goes straight to packing. Off: the customer gets the usual confirmation message first." checked={preConfirmed} onChange={setPreConfirmed} />
          </div>
        </Card>

        {act.error && <Notice tone="error">{act.error}</Notice>}
        <Button type="submit" size="lg" loading={act.busy === "save"} loadingText="Saving order…">
          Save order
        </Button>
      </form>

      <VariantPicker open={picker} onClose={() => setPicker(false)} onPick={add} />
    </>
  );
}
