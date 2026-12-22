"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice, Select, Textarea } from "@/components/ui/Field";
import { ApiError, call, errorMessage } from "@/lib/client";
import { rs } from "@/lib/format";
import type { City, PublicOrder } from "@/lib/types";
import { CityPicker } from "./CityPicker";
import { EmptyState } from "./Constellation";
import { QuoteLoading } from "./BagContents";
import { DeliverTo, OrderHeader, OrderItems } from "./OrderView";

interface View {
  order: PublicOrder;
  can: { confirm: boolean; cancel: boolean; editAddress: boolean; submitPayment: boolean; requestExchange: boolean };
  paymentAccounts: { method: string; title: string; accountName: string; accountNumber: string; iban?: string; instructions?: string }[];
  exchangeWindowDays: number;
}

const REASONS = ["Wrong size", "Damaged", "Not as pictured", "Wrong item", "Other"] as const;

export function OrderActions({ token }: { token: string }) {
  const [view, setView] = useState<View | null>(null);
  const [loadError, setLoadError] = useState<{ expired: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [dialog, setDialog] = useState<null | "cancel" | "address" | "exchange">(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [cities, setCities] = useState<City[]>([]);
  // form state
  const [reason, setReason] = useState("");
  const [address, setAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [cityId, setCityId] = useState("");
  const [txn, setTxn] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [exReason, setExReason] = useState<(typeof REASONS)[number]>("Wrong size");
  const [exDetails, setExDetails] = useState("");

  const t = encodeURIComponent(token);
  const load = useCallback(async () => {
    try {
      setView(await call<View>(`/o/${t}`));
      setLoadError(null);
    } catch (e) {
      const x = e as ApiError;
      setLoadError({ expired: x.status === 410 || x.status === 404, message: x.message });
    }
  }, [t]);
  useEffect(() => {
    void load();
  }, [load]);

  async function act(name: string, fn: () => Promise<{ order: PublicOrder }>, done: string) {
    setBusy(name);
    setMsg(null);
    setFields({});
    try {
      await fn();
      setDialog(null);
      setMsg({ tone: "success", text: done });
      await load();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      const x = e as ApiError;
      setFields(x.fields ?? {});
      setMsg({ tone: "error", text: errorMessage(e) });
      // Someone else (or another tab) changed the order: show it as it is now.
      if (x.status === 409) await load();
    } finally {
      setBusy(null);
    }
  }

  if (loadError)
    return (
      <EmptyState title={loadError.expired ? "This link has expired" : "We couldn't open your order"} action={loadError.expired ? <ButtonLink href="/track">Track my order</ButtonLink> : <Button onClick={() => void load()}>Try again</Button>}>
        {loadError.expired ? "You can still see your order with your order number and mobile number." : loadError.message}
      </EmptyState>
    );
  if (!view) return <QuoteLoading />;

  const { order: o, can } = view;
  const openAddress = () => {
    setAddress(o.customer.address);
    setLandmark(o.customer.landmark ?? "");
    setCityId(o.customer.cityId ?? "");
    setFields({});
    setDialog("address");
    if (!cities.length) void call<{ cities: City[] }>("/cities").then((r) => setCities(r.cities)).catch(() => {});
  };

  return (
    <div className="container-page max-w-3xl space-y-4 pb-10 pt-6 lg:pt-10">
      <OrderHeader o={o} />
      {msg && !dialog && <Notice tone={msg.tone} title={msg.text} />}

      {can.confirm && (
        <section className="rounded-md bg-white p-5 md:p-7" aria-label="Confirm your order">
          <h2 className="text-2xl">Is everything right?</h2>
          <p className="mt-1.5 text-ink-muted">
            Check the address below, then confirm. You&apos;ll pay <span className="tnum font-semibold text-ink">{rs(o.codAmount || o.total)}</span> in cash on delivery.
          </p>
          <Button size="lg" full className="mt-5" loading={busy === "confirm"} loadingText="Confirming…" onClick={() => act("confirm", () => call(`/o/${t}/confirm`, { method: "POST" }), "Confirmed. We're packing your order.")}>
            Confirm my order
          </Button>
        </section>
      )}

      {can.submitPayment && (
        <section className="rounded-md bg-white p-5 md:p-7" aria-label="Payment">
          <h2 className="text-2xl">{o.payment?.rejectReason ? "Please share your payment again" : o.payment?.submittedAt ? "We're checking your payment" : "Send your payment"}</h2>
          {o.payment?.rejectReason && (
            <Notice tone="warning" title="We couldn't match your payment" className="mt-3">
              {o.payment.rejectReason}
            </Notice>
          )}
          {o.payment?.submittedAt && !o.payment.rejectReason ? (
            <p className="mt-2 text-ink-muted">Thanks. We&apos;ll confirm as soon as we&apos;ve checked it. If you sent the wrong details, you can send them again below.</p>
          ) : (
            <p className="mt-2 text-ink-muted">
              Send exactly <span className="tnum font-semibold text-ink">{rs(o.payNow ?? o.total)}</span> to one of these accounts, then share the transaction ID and a screenshot.
              {o.isCustom && o.codAmount > 0 ? ` The remaining ${rs(o.codAmount)} is paid in cash on delivery.` : ""}
              {o.isCustom ? " We start making your set as soon as the payment is checked." : ""}
            </p>
          )}
          {view.paymentAccounts.length === 0 ? (
            <Notice tone="warning" title="Account details aren't available right now. Please message us." className="mt-4" />
          ) : (
            <ul className="mt-4 space-y-3">
              {view.paymentAccounts.map((a, i) => (
                <li key={i} className="rounded-md border border-line p-4 text-[15px]">
                  <p className="font-semibold">{a.title}</p>
                  <dl className="mt-1.5 grid grid-cols-[110px_1fr] gap-x-3 gap-y-1">
                    <dt className="text-ink-muted">Name</dt>
                    <dd>{a.accountName}</dd>
                    <dt className="text-ink-muted">Number</dt>
                    <dd className="tnum select-all break-all font-medium">{a.accountNumber}</dd>
                    {a.iban && (
                      <>
                        <dt className="text-ink-muted">IBAN</dt>
                        <dd className="tnum select-all break-all">{a.iban}</dd>
                      </>
                    )}
                  </dl>
                  {a.instructions && <p className="mt-2 text-sm text-ink-muted">{a.instructions}</p>}
                </li>
              ))}
            </ul>
          )}
          <form
            className="mt-5 space-y-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              const f: Record<string, string> = {};
              if (txn.trim().length < 4) f.transactionId = "Enter the transaction ID from your receipt.";
              if (!file) f.screenshot = "Add a screenshot of the payment.";
              else if (file.size > 15 * 1024 * 1024) f.screenshot = "That file is over 15 MB. Choose a smaller one.";
              setFields(f);
              if (Object.keys(f).length || !file) return;
              const fd = new FormData();
              fd.append("transactionId", txn.trim());
              fd.append("screenshot", file);
              void act("payment", () => call(`/o/${t}/payment`, { form: fd }), "Thanks. We're checking your payment now.");
            }}
          >
            <Input label="Transaction ID" value={txn} onChange={(e) => setTxn(e.target.value)} error={fields.transactionId} autoComplete="off" />
            <div>
              <label htmlFor="shot" className="mb-1.5 block text-sm font-semibold">
                Payment screenshot
              </label>
              <input id="shot" type="file" accept="image/jpeg,image/png,image/webp,image/heic" onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-invalid={!!fields.screenshot || undefined} className="block w-full rounded-md border border-line bg-white text-sm file:mr-3 file:min-h-12 file:border-0 file:bg-raat file:px-4 file:font-semibold file:text-white" />
              {fields.screenshot ? (
                <p role="alert" className="mt-1.5 text-sm text-error">
                  {fields.screenshot}
                </p>
              ) : (
                <p className="mt-1.5 text-sm text-ink-muted">Only our team can see it.</p>
              )}
            </div>
            <Button type="submit" size="lg" full loading={busy === "payment"} loadingText="Sending…">
              Share payment details
            </Button>
          </form>
        </section>
      )}

      <OrderItems o={o} />
      <DeliverTo o={o} />

      {(can.editAddress || can.cancel || can.requestExchange) && (
        <div className="flex flex-wrap gap-3">
          {can.editAddress && (
            <Button variant="secondary" onClick={openAddress}>
              Change address
            </Button>
          )}
          {can.requestExchange && (
            <Button variant="secondary" onClick={() => { setFields({}); setMsg(null); setDialog("exchange"); }}>
              Request an exchange
            </Button>
          )}
          {can.cancel && (
            <Button variant="danger" onClick={() => { setMsg(null); setDialog("cancel"); }}>
              Cancel order
            </Button>
          )}
        </div>
      )}
      {o.orderStatus === "cancelled" &&
        (o.isCustom ? (
          <ButtonLink href="/design-your-own" variant="secondary">
            Design another
          </ButtonLink>
        ) : (
          <ButtonLink href={`/reorder/${t}`} variant="secondary">
            Order these again
          </ButtonLink>
        ))}
      {o.isCustom && o.orderStatus === "confirmed" && <p className="text-sm text-ink-muted">A custom set is made only for you, so it can&apos;t be cancelled here once making has started. Message us if something is wrong.</p>}
      {o.exchangeRequests && o.exchangeRequests.length > 0 && (
        <Notice tone="info" title="Exchange request">
          {o.exchangeRequests[o.exchangeRequests.length - 1].reason}: {o.exchangeRequests[o.exchangeRequests.length - 1].status === "requested" ? "received. We'll message you within a day." : o.exchangeRequests[o.exchangeRequests.length - 1].status}
        </Notice>
      )}
      {o.orderStatus === "delivered" && !o.isCustom && !can.requestExchange && !(o.exchangeRequests ?? []).length && <p className="text-sm text-ink-muted">The {view.exchangeWindowDays}-day exchange period for this order has ended.</p>}

      <Dialog
        open={dialog === "cancel"}
        onClose={() => setDialog(null)}
        title="Cancel this order?"
        side="bottom"
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" full onClick={() => setDialog(null)}>
              Keep my order
            </Button>
            <Button variant="danger" full loading={busy === "cancel"} onClick={() => act("cancel", () => call(`/o/${t}/cancel`, { body: { reason: reason.trim() } }), "Your order is cancelled. Nothing is owed.")}>
              Cancel order
            </Button>
          </div>
        }
      >
        {msg?.tone === "error" && <Notice tone="error" title={msg.text} className="mb-3" />}
        <p className="mb-4 text-ink-muted">{o.isCustom ? "Your custom set won't be made. This can't be undone, but you can send a new request." : "The pieces go back on sale straight away. This can't be undone, but you can order again."}</p>
        <Textarea label="Why are you cancelling?" optional rows={2} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Dialog>

      <Dialog
        open={dialog === "address"}
        onClose={() => setDialog(null)}
        title="Change address"
        side="bottom"
        footer={
          <Button full size="lg" loading={busy === "address"} onClick={() => act("address", () => call(`/o/${t}/address`, { body: { address: address.trim(), landmark: landmark.trim(), ...(cityId ? { cityId } : {}) } }), "Address updated.")}>
            Save address
          </Button>
        }
      >
        {msg?.tone === "error" && <Notice tone="error" title={msg.text} className="mb-3" />}
        <div className="space-y-4 pb-40">
          {cities.length > 0 && <CityPicker cities={cities} value={cityId} onChange={setCityId} error={fields.cityId} />}
          <Textarea label="Address" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} error={fields.address} />
          <Input label="Nearest landmark" optional value={landmark} onChange={(e) => setLandmark(e.target.value)} error={fields.landmark} />
          <p className="text-sm text-ink-muted">If the city changes, the delivery charge may change too. The new total will show on this page.</p>
        </div>
      </Dialog>

      <Dialog
        open={dialog === "exchange"}
        onClose={() => setDialog(null)}
        title="Request an exchange"
        side="bottom"
        footer={
          <Button full size="lg" loading={busy === "exchange"} onClick={() => act("exchange", () => call(`/o/${t}/exchange`, { body: { reason: exReason, details: exDetails.trim() } }), "We've got your request. We'll message you within a day.")}>
            Send request
          </Button>
        }
      >
        {msg?.tone === "error" && <Notice tone="error" title={msg.text} className="mb-3" />}
        <div className="space-y-4">
          <Select label="What went wrong?" value={exReason} onChange={(e) => setExReason(e.target.value as (typeof REASONS)[number])}>
            {REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Select>
          <Textarea label="Tell us a little more" rows={3} maxLength={600} value={exDetails} onChange={(e) => setExDetails(e.target.value)} error={fields.details} hint="Which piece, and what you'd like instead." />
        </div>
      </Dialog>
    </div>
  );
}
