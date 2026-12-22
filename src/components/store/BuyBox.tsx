"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Input, Notice, Select } from "@/components/ui/Field";
import { call, errorMessage } from "@/lib/client";
import { cx, rs, waLink } from "@/lib/format";
import { CUSTOM_SIZE_SLUG, loadSavedMeasurements, parseWidth, saveMeasurements } from "@/lib/measurements";
import { track } from "@/lib/tracking";
import type { City, Product, Site, Variant } from "@/lib/types";
import { useBag } from "./Bag";
import { Gallery } from "./Gallery";
import { MeasurementFields } from "./Measurements";

function BackInStock({ variant }: { variant: Variant }) {
  const [channel, setChannel] = useState<"whatsapp" | "email">("whatsapp");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  if (done) return <Notice tone="success" title={done} />;
  return (
    <form
      className="rounded-md border border-line bg-white p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        try {
          const r = await call<{ message: string }>("/back-in-stock", { body: { variantId: variant.id, channel, contact } });
          setDone(r.message);
        } catch (e2) {
          setErr(errorMessage(e2));
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="font-semibold">Tell me when it&apos;s back</p>
      <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="How should we tell you?">
        {(["whatsapp", "email"] as const).map((c) => (
          <button key={c} type="button" role="radio" aria-checked={channel === c} onClick={() => { setChannel(c); setContact(""); setErr(null); }} className={cx("min-h-11 rounded-md border text-sm font-medium", channel === c ? "border-raat bg-raat text-white" : "border-line bg-white")}>
            {c === "whatsapp" ? "WhatsApp" : "Email"}
          </button>
        ))}
      </div>
      <div className="mt-3">
        <Input
          label={channel === "whatsapp" ? "Mobile number" : "Email"}
          type={channel === "whatsapp" ? "tel" : "email"}
          inputMode={channel === "whatsapp" ? "tel" : "email"}
          autoComplete={channel === "whatsapp" ? "tel" : "email"}
          placeholder={channel === "whatsapp" ? "0300 1234567" : "you@example.com"}
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          error={err}
          required
        />
      </div>
      <Button type="submit" variant="night" full className="mt-3" loading={busy}>
        Tell me
      </Button>
      <p className="mt-2 text-xs text-ink-muted">One message when this piece is back. Nothing else.</p>
    </form>
  );
}

function DeliveryEstimate({ cities, site, price }: { cities: City[]; site: Site | null; price: number }) {
  const [cityId, setCityId] = useState("");
  useEffect(() => {
    try {
      setCityId(localStorage.getItem("ds_city") ?? "");
    } catch {
      /* ignore */
    }
  }, []);
  const city = cities.find((c) => c.id === cityId);
  const threshold = site?.delivery.freeDeliveryThreshold ?? 0;
  const free = threshold > 0 && price >= threshold;
  return (
    <div>
      <Select
        label="Delivery to"
        value={cityId}
        onChange={(e) => {
          setCityId(e.target.value);
          try {
            localStorage.setItem("ds_city", e.target.value);
          } catch {
            /* ignore */
          }
        }}
      >
        <option value="">Choose your city</option>
        {cities.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>
      <p className="mt-2 text-sm text-ink-muted" aria-live="polite">
        {city ? (
          <>
            <span className="tnum font-medium text-ink">{free ? "Free delivery" : `Delivery ${rs(city.deliveryFee)}`}</span>, usually {city.etaMinDays} to {city.etaMaxDays} working days after you confirm.
            {!city.codAvailable && " Cash on delivery isn't available for this city; advance payment only."}
          </>
        ) : (
          <>
            Usually {site?.delivery.defaultEtaMinDays ?? 2} to {site?.delivery.defaultEtaMaxDays ?? 5} working days.{threshold > 0 && ` Free delivery over ${rs(threshold)}.`}
          </>
        )}
      </p>
    </div>
  );
}

export function BuyBox({ product, cities, site, siteUrl }: { product: Product; cities: City[]; site: Site | null; siteUrl: string }) {
  const sp = useSearchParams();
  const router = useRouter();
  const { add } = useBag();
  const wanted = sp.get("v");
  const first = product.variants.find((v) => v.id === wanted) ?? product.variants.find((v) => v.available) ?? product.variants[0];
  const [variantId, setVariantId] = useState(first?.id ?? "");
  const [qty, setQty] = useState(1);
  const [stuck, setStuck] = useState(false);
  const mainBtn = useRef<HTMLDivElement>(null);
  const variant = product.variants.find((v) => v.id === variantId) ?? first;

  // Made to order: today's making slots, asked live because this page is saved ahead of time.
  const madeToOrder = !!product.madeToOrder;
  const [slots, setSlots] = useState<number | null>(product.slotsLeftToday ?? null);
  useEffect(() => {
    if (!madeToOrder) return;
    call<{ slotsLeftToday: number | null }>(`/products/${encodeURIComponent(product.slug)}/making`)
      .then((r) => setSlots(r.slotsLeftToday))
      .catch(() => undefined);
  }, [madeToOrder, product.slug]);
  const slotsFull = madeToOrder && slots === 0;
  useEffect(() => {
    if (madeToOrder && slots) setQty((q) => Math.min(q, slots));
  }, [madeToOrder, slots]);

  // "Send my measurements": ten widths, pre-filled from this device when saved before.
  const [widths, setWidths] = useState<string[]>(() => Array.from({ length: 10 }, () => ""));
  const [remember, setRemember] = useState(true);
  const [prefilled, setPrefilled] = useState(false);
  const [showWidthErrors, setShowWidthErrors] = useState(false);
  useEffect(() => {
    const saved = loadSavedMeasurements();
    if (!saved) return;
    setWidths(saved.map(String));
    setPrefilled(true);
  }, []);

  const axes = useMemo(() => {
    const m = new Map<string, { name: string; options: { slug: string; name: string }[] }>();
    for (const v of product.variants)
      for (const o of v.options) {
        const a = m.get(o.axis) ?? { name: o.axisName, options: [] };
        if (!a.options.some((x) => x.slug === o.slug)) a.options.push({ slug: o.slug, name: o.name });
        m.set(o.axis, a);
      }
    return [...m.entries()];
  }, [product.variants]);

  useEffect(() => {
    if (!variant) return;
    track("ViewContent", { value: variant.price, contentIds: [variant.id] });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per product view
  }, [product.id]);

  // The sticky bar appears once the main button has scrolled away.
  useEffect(() => {
    const el = mainBtn.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  if (!variant) return <Notice tone="warning" title="This piece isn't available right now." />;

  const pick = (axis: string, slug: string) => {
    const want = new Map(variant.options.map((o) => [o.axis, o.slug]));
    want.set(axis, slug);
    const exact = product.variants.find((v) => v.options.every((o) => want.get(o.axis) === o.slug));
    const next = exact ?? product.variants.find((v) => v.options.some((o) => o.axis === axis && o.slug === slug));
    if (next) {
      setVariantId(next.id);
      setQty(1);
    }
  };
  const optionAvailable = (axis: string, slug: string) => {
    const want = new Map(variant.options.map((o) => [o.axis, o.slug]));
    want.set(axis, slug);
    return product.variants.some((v) => v.available && v.options.every((o) => want.get(o.axis) === o.slug));
  };

  const focusImage = product.images.find((im) => im.variantIds?.includes(variant.id))?.id ?? null;
  const maxQty = madeToOrder ? Math.min(10, slots ?? 10) : (variant.lowStock ?? 10);
  const needsMeasurements = !!product.acceptsMeasurements && variant.options.some((o) => o.axis === "size" && o.slug === CUSTOM_SIZE_SLUG);
  // On a product that takes measurements, the "custom" size is the "Send my measurements" choice.
  const optionName = (axis: string, o: { slug: string; name: string }) => (product.acceptsMeasurements && axis === "size" && o.slug === CUSTOM_SIZE_SLUG ? "Send my measurements" : o.name);
  const wa = site?.business.whatsapp;
  const url = `${siteUrl}/product/${product.slug}${product.variants.length > 1 ? `?v=${variant.id}` : ""}`;
  /** Adds to the bag. Returns false (and shows what to fix) when measurements are needed and not complete. */
  const addNow = (from: HTMLElement | null, open = true) => {
    let measurements: number[] | undefined;
    if (needsMeasurements) {
      const parsed = widths.map(parseWidth);
      const firstBad = parsed.findIndex((n) => n === null);
      if (firstBad > -1) {
        setShowWidthErrors(true);
        const el = document.getElementById(`measure-${firstBad}`);
        el?.scrollIntoView({ block: "center" });
        el?.focus({ preventScroll: true });
        return false;
      }
      measurements = parsed as number[];
      if (remember) saveMeasurements(measurements);
    }
    add([{ variantId: variant.id, qty, measurements }], { from, open, value: variant.price * qty });
    return true;
  };

  return (
    <div className="grid gap-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14">
      <Gallery images={product.images} video={product.video} title={product.title} focusImageId={focusImage} />

      <div className="lg:sticky lg:top-24 lg:self-start">
        {product.isDemo && <p className="mb-3 inline-block rounded-sm bg-warning-bg px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-warning">Demo product, not for sale</p>}
        <h1 className="text-[30px] lg:text-[42px]">{product.title}</h1>
        <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="tnum text-2xl font-semibold">{rs(variant.price)}</span>
          {variant.compareAtPrice && variant.compareAtPrice > variant.price && (
            <span className="tnum text-base text-ink-muted">
              <span className="sr-only">Was </span>
              <s>{rs(variant.compareAtPrice)}</s>
            </span>
          )}
        </p>

        {axes.map(([axis, a]) => {
          const current = variant.options.find((o) => o.axis === axis);
          return (
            <fieldset key={axis} className="mt-6">
              <legend className="mb-2 text-sm font-semibold">
                {a.name}: <span className="font-normal text-ink-muted">{current && optionName(axis, current)}</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {a.options.map((o) => {
                  const on = current?.slug === o.slug;
                  const ok = optionAvailable(axis, o.slug);
                  return (
                    <button
                      key={o.slug}
                      type="button"
                      onClick={() => pick(axis, o.slug)}
                      aria-pressed={on}
                      className={cx(
                        "relative min-h-11 min-w-12 rounded-md border px-4 text-[15px] font-medium transition-colors",
                        on ? "border-raat bg-raat text-white" : "border-line bg-white hover:border-raat",
                        !ok && !on && "text-ink-muted line-through decoration-ink-muted/60",
                      )}
                    >
                      {optionName(axis, o)}
                      {!ok && <span className="sr-only"> (sold out)</span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          );
        })}

        {needsMeasurements && variant.available && !slotsFull && (
          <MeasurementFields
            values={widths}
            onChange={(i, text) => {
              setWidths((w) => w.map((x, j) => (j === i ? text : x)));
              setPrefilled(false);
            }}
            showErrors={showWidthErrors}
            remember={remember}
            onRemember={setRemember}
            prefilled={prefilled}
          />
        )}

        <div className="mt-6" ref={mainBtn}>
          {madeToOrder && !!product.makingDays && (
            <p className="mb-3 text-sm font-medium">
              Made to order. Ready to ship in {product.makingDays} {product.makingDays === 1 ? "day" : "days"}.
            </p>
          )}
          {slotsFull ? (
            <Notice tone="warning" title="Today's making slots are taken. Order tomorrow.">
              We make a limited number of these each day. Ordering opens again tomorrow.
            </Notice>
          ) : variant.available ? (
            <>
              {madeToOrder && slots !== null && slots <= 3 && (
                <p className="mb-3 text-sm font-medium text-warning" role="status">
                  {slots === 1 ? "1 making slot left today." : `${slots} making slots left today.`}
                </p>
              )}
              {variant.lowStock !== null && (
                <p className="mb-3 text-sm font-medium text-warning" role="status">
                  Only {variant.lowStock} left.
                </p>
              )}
              <div className="flex gap-3">
                <div className="inline-flex shrink-0 items-center rounded-md border border-line bg-white" role="group" aria-label="Quantity">
                  <button type="button" className="grid size-13 place-items-center text-lg disabled:opacity-40" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="One fewer">
                    −
                  </button>
                  <span className="tnum w-7 text-center" aria-live="polite">
                    {qty}
                  </span>
                  <button type="button" className="grid size-13 place-items-center text-lg disabled:opacity-40" onClick={() => setQty((q) => Math.min(maxQty, q + 1))} disabled={qty >= maxQty} aria-label="One more">
                    +
                  </button>
                </div>
                <Button size="lg" full onClick={(e) => addNow(e.currentTarget)}>
                  Add to bag
                </Button>
              </div>
              <Button
                variant="secondary"
                size="lg"
                full
                className="mt-3"
                onClick={() => {
                  if (addNow(null, false)) router.push("/checkout");
                }}
              >
                Buy now
              </Button>
            </>
          ) : (
            <>
              <p className="mb-3 font-semibold" role="status">
                Sold out{product.variants.length > 1 && variant.label ? ` in ${variant.label}` : ""}.
              </p>
              <BackInStock key={variant.id} variant={variant} />
            </>
          )}
          {wa && (
            <ButtonLink href={waLink(wa, `Assalam o alaikum, I have a question about ${product.title}${variant.label ? ` (${variant.label})` : ""}: ${url}`)} variant="ghost" full className={slotsFull ? "mt-3" : "mt-2"}>
              Ask on WhatsApp
            </ButtonLink>
          )}
        </div>

        <div className="mt-6 space-y-4 rounded-md bg-white p-4">
          <DeliveryEstimate cities={cities} site={site} price={variant.price * qty} />
          <ul className="space-y-1.5 border-t border-line pt-4 text-sm text-ink-muted">
            {site?.payments.codEnabled !== false && <li>Cash on delivery: pay when your parcel arrives.</li>}
            {!!site?.payments.advanceDiscountPercent && site.payments.methods.length > 0 && <li>Pay in advance and save {site.payments.advanceDiscountPercent}%.</li>}
            <li>
              {site?.exchangeWindowDays ?? 7}-day exchange if something isn&apos;t right.{" "}
              <Link href="/p/exchange-and-returns" className="underline underline-offset-4 hover:text-ink">
                How it works
              </Link>
            </li>
          </ul>
        </div>
      </div>

      {variant.available && !slotsFull && (
        <div className={cx("fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white px-4 py-3 transition-transform duration-200 lg:hidden no-print", stuck ? "translate-y-0" : "translate-y-full")} aria-hidden={!stuck}>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="line-clamp-1 text-sm font-medium">{product.title}</p>
              <p className="tnum text-sm text-ink-muted">{rs(variant.price)}</p>
            </div>
            <Button tabIndex={stuck ? 0 : -1} onClick={(e) => addNow(e.currentTarget)} className="min-h-12 shrink-0 px-6">
              Add to bag
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
