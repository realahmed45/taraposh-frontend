"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Picture } from "@/components/Picture";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Input, Notice, Textarea } from "@/components/ui/Field";
import { ApiError, call } from "@/lib/client";
import { cx, newId, normalizePkMobile, rs } from "@/lib/format";
import { metaIds, readAttribution, track } from "@/lib/tracking";
import type { City, Quote, Site } from "@/lib/types";
import { useBag } from "./Bag";
import { CouponBox, LineNotes, QuoteLoading, Totals, lineProblem } from "./BagContents";
import { CityPicker } from "./CityPicker";
import { EmptyState } from "./Constellation";

type Method = "cod" | "bank" | "easypaisa" | "jazzcash";
const METHOD_LABEL: Record<Method, string> = { cod: "Cash on delivery", bank: "Bank transfer", easypaisa: "Easypaisa", jazzcash: "JazzCash" };
const FORM_KEY = "ds_checkout_form";
const IDEM_KEY = "ds_checkout_key";

interface Form {
  name: string;
  phone: string;
  email: string;
  cityId: string;
  address: string;
  landmark: string;
  note: string;
}
const EMPTY: Form = { name: "", phone: "", email: "", cityId: "", address: "", landmark: "", note: "" };

export interface PlacedOrder {
  orderNumber: string;
  orderToken: string;
  total: number;
  paymentMethod: Method;
  purchaseEventId: string;
  items: { variantId: string; qty: number; unitPrice: number; title: string; madeToOrder?: boolean; makingDays?: number | null }[];
}

export function Checkout({ cities: savedCities, site }: { cities: City[]; site: Site | null }) {
  const router = useRouter();
  // The page is saved ahead of time. If the shop API was unreachable at that moment the
  // saved list is empty, so ask again from the browser instead of showing no cities.
  const [cities, setCities] = useState(savedCities);
  useEffect(() => {
    if (savedCities.length) return;
    call<{ cities: City[] }>("/cities")
      .then((r) => setCities(r.cities))
      .catch(() => undefined);
  }, [savedCities]);
  const { items, ready, couponCode, clear, refresh } = useBag();
  const [form, setForm] = useState<Form>(EMPTY);
  const [method, setMethod] = useState<Method>("cod");
  const [optIn, setOptIn] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [placed, setPlaced] = useState(false);
  const started = useRef(false);
  const seq = useRef(0);
  const errorBox = useRef<HTMLDivElement>(null);

  // Remember what was typed, so a refresh or a slow connection doesn't lose it.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(FORM_KEY) ?? "null") as Partial<Form> | null;
      const city = localStorage.getItem("ds_city") ?? "";
      setForm((f) => ({ ...f, cityId: city, ...(saved ?? {}) }));
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(FORM_KEY, JSON.stringify(form));
    } catch {
      /* ignore */
    }
  }, [form]);

  const city = cities.find((c) => c.id === form.cityId);
  const codAllowed = site?.payments.codEnabled !== false && (city ? city.codAvailable : true) && (!quote || !site?.payments.codMaxOrder || quote.subtotal <= site.payments.codMaxOrder);
  const advanceMethods = (site?.payments.methods ?? []).filter((m): m is Method => m === "bank" || m === "easypaisa" || m === "jazzcash");
  useEffect(() => {
    if (method === "cod" && !codAllowed && advanceMethods.length) setMethod(advanceMethods[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to COD becoming unavailable
  }, [codAllowed]);

  // The full total, with delivery for the chosen city and payment method, from the server.
  useEffect(() => {
    if (!ready || !items.length) return;
    const mine = ++seq.current;
    setQuoting(true);
    const t = setTimeout(() => {
      call<Quote>("/cart/quote", { body: { items, couponCode: couponCode || null, cityId: form.cityId || null, paymentMethod: method, phone: normalizePkMobile(form.phone) } })
        .then((q) => {
          if (mine !== seq.current) return;
          setQuote(q);
          if (!started.current) {
            started.current = true;
            track("InitiateCheckout", { value: q.total, contentIds: q.lines.map((l) => l.variantId) });
          }
        })
        .catch(() => {})
        .finally(() => mine === seq.current && setQuoting(false));
    }, 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- phone only matters for per-phone coupon limits, checked again on submit
  }, [items, couponCode, form.cityId, method, ready]);

  const set = (k: keyof Form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: "" }));
  };

  function validate() {
    const e: Record<string, string> = {};
    if (form.name.trim().length < 2) e.name = "Enter your full name.";
    if (!normalizePkMobile(form.phone)) e.phone = "Enter a Pakistani mobile number, like 0300 1234567.";
    if (form.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) e.email = "That email doesn't look right. Fix it or leave it empty.";
    if (!form.cityId) e.cityId = "Choose your city from the list.";
    if (form.address.trim().length < 8) e.address = "Add house number, street and area.";
    return e;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (busy) return;
    const e = validate();
    setErrors(e);
    setFormError(null);
    if (Object.keys(e).length) {
      const first = document.querySelector<HTMLElement>("[aria-invalid='true']");
      first?.focus();
      first?.scrollIntoView({ block: "center" });
      return;
    }
    setBusy(true);
    // One key per attempt at this bag: a double tap or a retry can never make two orders.
    let key = "";
    try {
      key = sessionStorage.getItem(IDEM_KEY) ?? "";
      if (!key) {
        key = newId(32);
        sessionStorage.setItem(IDEM_KEY, key);
      }
    } catch {
      key = newId(32);
    }
    const a = readAttribution();
    const { fbp, fbc } = metaIds();
    try {
      const r = await call<PlacedOrder>("/checkout", {
        body: {
          idempotencyKey: key,
          items,
          couponCode: couponCode || null,
          paymentMethod: method,
          customer: { name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim(), cityId: form.cityId, address: form.address.trim(), landmark: form.landmark.trim(), note: form.note.trim() },
          marketingOptIn: { email: optIn && !!form.email.trim(), whatsapp: optIn },
          tracking: { utmSource: a?.utmSource, utmMedium: a?.utmMedium, utmCampaign: a?.utmCampaign, utmContent: a?.utmContent, utmTerm: a?.utmTerm, fbclid: a?.fbclid, gclid: a?.gclid, landingPage: a?.landingPage, fbp, fbc },
        },
      });
      setPlaced(true);
      try {
        sessionStorage.setItem("ds_last_order", JSON.stringify(r));
        sessionStorage.removeItem(IDEM_KEY);
        sessionStorage.removeItem(FORM_KEY);
        localStorage.setItem("ds_city", form.cityId);
      } catch {
        /* ignore */
      }
      clear();
      router.replace(`/thank-you?o=${encodeURIComponent(r.orderToken)}`);
    } catch (err) {
      const x = err as ApiError;
      const fields: Record<string, string> = {};
      for (const [k, v] of Object.entries(x.fields ?? {})) fields[k.replace(/^customer\./, "")] = v;
      setErrors(fields);
      setFormError(x.message || "We couldn't place your order. Please try again.");
      // Stock or price changed: start a fresh attempt and show the bag as it is now.
      if (x.status === 409 || x.code === "stock_changed" || x.code === "bag_changed") {
        try {
          sessionStorage.removeItem(IDEM_KEY);
        } catch {
          /* ignore */
        }
        refresh();
      }
      setBusy(false);
      setTimeout(() => errorBox.current?.focus(), 50);
    }
  }

  if (!ready || placed) return <QuoteLoading />;
  if (!items.length)
    return (
      <EmptyState title="Nothing to check out yet" action={<ButtonLink href="/shop">Browse the collection</ButtonLink>}>
        Your bag is empty.
      </EmptyState>
    );

  const disc = site?.payments.advanceDiscountPercent ?? 0;
  const methods: Method[] = [...(site?.payments.codEnabled !== false ? (["cod"] as Method[]) : []), ...advanceMethods];

  return (
    <div className="container-page pb-10 pt-6 lg:pt-10">
      <h1 className="text-[32px] lg:text-[48px]">Checkout</h1>
      <p className="mt-1 text-ink-muted">No account needed. It takes about a minute.</p>

      <form onSubmit={submit} noValidate className="mt-6 grid gap-8 lg:grid-cols-[1fr_400px] lg:gap-14">
        <div className="space-y-8">
          {formError && (
            <div ref={errorBox} tabIndex={-1}>
              <Notice tone="error" title={formError}>
                {quote?.hasProblems && (
                  <Link href="/bag" className="font-semibold underline underline-offset-4">
                    Review your bag
                  </Link>
                )}
              </Notice>
            </div>
          )}

          <fieldset className="space-y-4">
            <legend className="mb-3 font-display text-2xl">Who is it for?</legend>
            <Input label="Full name" name="name" autoComplete="name" value={form.name} onChange={set("name")} error={errors.name} required />
            <Input label="Mobile number" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" value={form.phone} onChange={set("phone")} error={errors.phone} hint="We'll message you here to confirm your order." required />
            <Input label="Email" name="email" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" optional value={form.email} onChange={set("email")} error={errors.email} hint="Get your receipt and tracking by email." />
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="mb-3 font-display text-2xl">Where should we deliver?</legend>
            <CityPicker
              cities={cities}
              value={form.cityId}
              onChange={(id) => {
                setForm((f) => ({ ...f, cityId: id }));
                if (id) setErrors((x) => ({ ...x, cityId: "" }));
              }}
              error={errors.cityId}
            />
            <Textarea label="Address" name="address" autoComplete="street-address" rows={2} placeholder="House number, street, area" value={form.address} onChange={set("address")} error={errors.address} required />
            <Input label="Nearest landmark" name="landmark" optional placeholder="A well-known shop, mosque or school nearby" value={form.landmark} onChange={set("landmark")} error={errors.landmark} hint="Helps the rider find you." />
            <Textarea label="Note for us" name="note" optional rows={2} maxLength={300} value={form.note} onChange={set("note")} error={errors.note} />
          </fieldset>

          <fieldset>
            <legend className="mb-3 font-display text-2xl">How would you like to pay?</legend>
            <div className="space-y-2" role="radiogroup" aria-label="Payment method">
              {methods.map((m) => {
                const off = m === "cod" && !codAllowed;
                const on = method === m;
                return (
                  <label key={m} className={cx("flex min-h-14 cursor-pointer items-start gap-3 rounded-md border bg-white px-4 py-3.5", on ? "border-raat ring-2 ring-raat/15" : "border-line", off && "cursor-not-allowed opacity-60")}>
                    <input type="radio" name="pay" className="mt-1 size-4 accent-[var(--color-raat)]" checked={on} disabled={off} onChange={() => setMethod(m)} />
                    <span className="flex-1">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="font-semibold">{METHOD_LABEL[m]}</span>
                        {m !== "cod" && disc > 0 && <span className="text-sm font-medium text-success">Save {disc}%</span>}
                      </span>
                      <span className="block text-sm text-ink-muted">
                        {m === "cod"
                          ? off
                            ? city && !city.codAvailable
                              ? `Not available for ${city.name}. Please pay in advance.`
                              : `Not available for orders over ${rs(site?.payments.codMaxOrder ?? 0)}. Please pay in advance.`
                            : "Pay the rider in cash when your parcel arrives."
                          : "Account details appear after you place the order. Then share the transaction ID and a screenshot."}
                      </span>
                    </span>
                  </label>
                );
              })}
              {methods.length === 0 && <Notice tone="warning" title="No payment method is available right now. Please message us." />}
            </div>
          </fieldset>

          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-ink-muted">
            <input type="checkbox" className="mt-0.5 size-5 accent-[var(--color-raat)]" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />
            <span>Tell me about new arrivals and offers now and then. Order updates are sent either way.</span>
          </label>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start" aria-label="Order summary">
          <div className="space-y-4 rounded-md bg-white p-5">
            <h2 className="text-2xl">Your order</h2>
            {!quote ? (
              <QuoteLoading />
            ) : (
              <>
                <ul className="divide-y divide-line">
                  {quote.lines.map((l) => (
                    <li key={l.key} className="flex gap-3 py-3">
                      <span className="relative block h-16 w-13 shrink-0 overflow-hidden rounded-sm bg-chaandi">{l.image && <Picture src={l.image} alt="" sizes="52px" />}</span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-sm font-medium leading-snug">{l.title}</span>
                        <span className="tnum block text-sm text-ink-muted">
                          {l.variantLabel ? `${l.variantLabel} · ` : ""}Qty {l.qty}
                        </span>
                        <LineNotes l={l} />
                        {l.problem && <span className="block text-sm text-error">{lineProblem(l)}</span>}
                      </span>
                      <span className="tnum shrink-0 text-sm font-medium">{rs(l.lineTotal)}</span>
                    </li>
                  ))}
                </ul>
                <CouponBox />
                {form.cityId ? (
                  <Totals quote={quote} showDelivery quoting={quoting} />
                ) : (
                  <>
                    <Totals quote={quote} quoting={quoting} />
                    <p className="text-sm text-ink-muted">Choose your city to see delivery and the full total.</p>
                  </>
                )}
                {quote.city && (
                  <p className="text-sm text-ink-muted">
                    Arrives in {quote.city.name} usually {quote.city.etaMinDays} to {quote.city.etaMaxDays} working days after you confirm.
                  </p>
                )}
                {quote.hasProblems && (
                  <Notice tone="warning" title="Something in your bag has changed">
                    <Link href="/bag" className="font-semibold underline underline-offset-4">
                      Review your bag
                    </Link>
                  </Notice>
                )}
              </>
            )}
            <Button type="submit" size="lg" full loading={busy} loadingText="Placing your order…" disabled={!quote || quote.hasProblems || methods.length === 0}>
              Place order{quote && form.cityId ? ` · ${rs(quote.total)}` : ""}
            </Button>
            <p className="text-center text-xs text-ink-muted">
              By placing the order you agree to our{" "}
              <Link href="/p/terms" className="underline underline-offset-2">
                terms
              </Link>{" "}
              and{" "}
              <Link href="/p/privacy" className="underline underline-offset-2">
                privacy policy
              </Link>
              .
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
