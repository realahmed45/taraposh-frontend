"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Field";
import { ApiError, call, errorMessage } from "@/lib/client";
import { dayToDate, days } from "@/lib/custom";
import type { PublicRequest, RequestView } from "@/lib/custom";
import { cx, pkDate, rs } from "@/lib/format";
import { formatHands, isMeasurements } from "@/lib/measurements";
import { QuoteLoading } from "./BagContents";
import { EmptyState, StarLine } from "./Constellation";

type Method = "bank" | "easypaisa" | "jazzcash";
const METHOD_LABEL: Record<Method, string> = { bank: "Bank transfer", easypaisa: "Easypaisa", jazzcash: "JazzCash" };

const STAGES = ["Request", "Quote", "Payment", "Making", "On its way"];
const STAGE_OF: Record<string, number> = { new: 0, quoted: 1, accepted: 2, paid: 3, making: 3, ready: 3, dispatched: 4 };

function statusLine(r: PublicRequest, expired: boolean) {
  if (expired) return "This quote has expired.";
  switch (r.status) {
    case "new":
      return "We've got your request.";
    case "quoted":
      return "Your quote is ready.";
    case "accepted":
      return "Accepted. Waiting for your payment.";
    case "paid":
      return "Payment received. Your set is next to be made.";
    case "making":
      return "We're making your set.";
    case "ready":
      return "Your set is ready. We're packing it.";
    case "dispatched":
      return "Your set is on its way.";
    case "declined":
      return "We can't make this one.";
    default:
      return "Your custom request";
  }
}

const Row = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => (
  <div className={cx("flex justify-between gap-4", strong ? "text-lg font-semibold" : "text-[15px]")}>
    <dt>{k}</dt>
    <dd className="tnum text-right">{v}</dd>
  </div>
);

/** The customer's private page for one custom request: its progress and, once sent, the quote to accept. */
export function QuoteView({ token }: { token: string }) {
  const router = useRouter();
  const justSent = useSearchParams().get("sent") === "1";
  const [view, setView] = useState<RequestView | null>(null);
  const [loadError, setLoadError] = useState<{ expired: boolean; message: string } | null>(null);
  const [method, setMethod] = useState<Method | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sketchOk, setSketchOk] = useState(true);

  const t = encodeURIComponent(token);
  const load = useCallback(async () => {
    try {
      const v = await call<RequestView>(`/custom/${t}`);
      setView(v);
      setMethod((m) => m || (v.paymentMethods.length === 1 ? v.paymentMethods[0] : ""));
      setLoadError(null);
    } catch (e) {
      const x = e as ApiError;
      setLoadError({ expired: x.status === 410 || x.status === 404, message: x.message });
    }
  }, [t]);
  useEffect(() => {
    void load();
  }, [load]);

  async function accept() {
    if (busy || !view) return;
    if (!method) return setError("Choose how you'd like to pay.");
    setBusy(true);
    setError(null);
    try {
      const r = await call<{ orderToken: string }>(`/custom/${t}/accept`, { body: { paymentMethod: method } });
      router.push(`/o/${encodeURIComponent(r.orderToken)}`);
    } catch (e) {
      setError(errorMessage(e));
      // Expired or changed while the page was open: show it as it is now.
      if ((e as ApiError).status === 409) await load();
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin + window.location.pathname);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (loadError)
    return (
      <EmptyState title={loadError.expired ? "This link has expired" : "We couldn't open your request"} action={loadError.expired ? <ButtonLink href="/design-your-own">Design your own</ButtonLink> : <Button onClick={() => void load()}>Try again</Button>}>
        {loadError.expired ? "Message us and we'll send you a new link, or start a new request." : loadError.message}
      </EmptyState>
    );
  if (!view) return <QuoteLoading />;

  const { request: r, expired } = view;
  const q = r.quote;
  const off = r.status === "declined" || expired;
  const set = [r.design.shape, r.design.length, r.design.finish].filter(Boolean).join(" · ");

  return (
    <div className="container-page max-w-3xl space-y-4 pb-10 pt-6 lg:pt-10">
      <div className="on-night rounded-md bg-raat px-5 py-7 text-white md:px-9 md:py-9">
        <p className="tnum text-sm text-white/65">
          Custom request {r.number} · {pkDate(r.createdAt)}
        </p>
        <h1 className="mt-1 text-[28px] md:text-4xl">{statusLine(r, expired)}</h1>
        <div className="mt-7">
          <StarLine stages={STAGES} current={STAGE_OF[r.status] ?? 0} problem={off ? r.status : undefined} />
        </div>
        {r.dueAt && ["paid", "making"].includes(r.status) && <p className="mt-6 text-sm text-white/80">It should be ready by {pkDate(r.dueAt)}.</p>}
      </div>

      {justSent && r.status === "new" && (
        <Notice tone="success" title="Request sent. Shukriya!">
          <p>We&apos;ll look at your idea and message you a quote with the price and the making time. There is nothing to pay until you accept it.</p>
          <p className="mt-2">This page is your private link to the request. Keep it to follow what happens next.</p>
          <Button variant="secondary" size="sm" className="mt-3 min-h-11" onClick={() => void copyLink()}>
            {copied ? "Link copied" : "Copy this link"}
          </Button>
        </Notice>
      )}
      {!justSent && r.status === "new" && <Notice tone="info" title="We're looking at your idea">We&apos;ll message you a quote with the price and the making time. There is nothing to pay until you accept it.</Notice>}

      {r.status === "declined" && (
        <section className="rounded-md bg-white p-5 md:p-7">
          <h2 className="text-2xl">We&apos;re sorry</h2>
          <p className="mt-2 text-ink-muted">{r.declineReason || "We aren't able to make this design."}</p>
          <ButtonLink href="/design-your-own" className="mt-5">
            Design another
          </ButtonLink>
        </section>
      )}

      {expired && (
        <section className="rounded-md bg-white p-5 md:p-7">
          <h2 className="text-2xl">Still want it?</h2>
          <p className="mt-2 text-ink-muted">The quote ran out{q ? ` on ${pkDate(q.expiresAt, true)}` : ""}, so nothing was charged. Send the request again and we&apos;ll quote it afresh.</p>
          <ButtonLink href="/design-your-own" className="mt-5">
            Ask again
          </ButtonLink>
        </section>
      )}

      {q && !off && (
        <section className="rounded-md bg-white p-5 md:p-7" aria-label="Your quote">
          <h2 className="text-2xl">{r.status === "quoted" ? "Your quote" : "What you accepted"}</h2>
          {q.note && <p className="mt-2 text-ink-muted">A note from us: {q.note}</p>}
          {q.hasSketch && sketchOk && (
            <figure className="mt-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- a private image served through this signed link */}
              <img src={`/api/custom/${t}/sketch`} alt="Our sketch of your design" className="mx-auto max-h-[60dvh] w-auto max-w-full rounded-md border border-line" onError={() => setSketchOk(false)} />
              <figcaption className="mt-1.5 text-center text-sm text-ink-muted">Our sketch of your design</figcaption>
            </figure>
          )}
          <dl className="mt-4 space-y-1.5">
            <Row k="Custom set" v={rs(q.price)} />
            <Row k="Delivery" v={q.deliveryFee ? rs(q.deliveryFee) : "Free"} />
            <div className="border-t border-line pt-2">
              <Row k="Total" v={rs(q.total)} strong />
            </div>
            <Row k="To pay now, in advance" v={rs(q.deposit)} />
            {q.deposit < q.total && <Row k="To pay on delivery" v={rs(q.total - q.deposit)} />}
          </dl>
          <dl className="mt-4 space-y-1.5 border-t border-line pt-4">
            <Row k="Making time" v={`${days(q.makingDays)} after your payment is checked`} />
            {r.status === "quoted" && <Row k="Quote open until" v={pkDate(q.expiresAt, true)} />}
          </dl>

          {view.canAccept && (
            <div className="mt-5">
              {view.paymentMethods.length === 0 ? (
                <Notice tone="warning" title="Advance payment isn't available right now. Please message us and we'll sort it out." />
              ) : (
                <>
                  <fieldset>
                    <legend className="mb-2 text-sm font-semibold">How would you like to pay the {rs(q.deposit)}?</legend>
                    <div className="space-y-2">
                      {view.paymentMethods.map((m) => (
                        <label key={m} className={cx("flex min-h-13 cursor-pointer items-center gap-3 rounded-md border bg-white px-4 py-3", method === m ? "border-raat ring-2 ring-raat/15" : "border-line")}>
                          <input type="radio" name="pay" className="size-4 accent-[var(--color-raat)]" checked={method === m} onChange={() => { setMethod(m); setError(null); }} />
                          <span className="font-semibold">{METHOD_LABEL[m]}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <p className="mt-3 text-sm text-ink-muted">Account details appear on the next page. Then share the transaction ID and a screenshot. We start making once the payment is checked; after that a custom set can&apos;t be cancelled or refunded.</p>
                  {error && <Notice tone="error" title={error} className="mt-3" />}
                  <Button size="lg" full className="mt-4" loading={busy} loadingText="One moment…" onClick={() => void accept()}>
                    Accept and pay · {rs(q.deposit)}
                  </Button>
                </>
              )}
            </div>
          )}
          {view.orderToken && r.status !== "quoted" && (
            <ButtonLink href={`/o/${encodeURIComponent(view.orderToken)}`} size="lg" full className="mt-5">
              {r.status === "accepted" ? "Go to payment" : "See my order"}
            </ButtonLink>
          )}
        </section>
      )}

      <section className="rounded-md bg-white p-5" aria-label="Your request">
        <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Your request</h2>
        <p className="mt-2 whitespace-pre-line text-[15px]">{r.design.description}</p>
        <dl className="mt-3 grid grid-cols-[120px_1fr] gap-x-3 gap-y-1 text-[15px]">
          {(
            [
              ["Set", set],
              ["Colours", r.design.colours.join(", ")],
              ["Vibe", r.design.vibe],
              ["Size", r.size.kind === "standard" ? r.size.standard : isMeasurements(r.size.measurements) ? `Left ${formatHands(r.size.measurements).left}; right ${formatHands(r.size.measurements).right}` : "Your measurements"],
              ["Needed by", r.neededBy ? pkDate(dayToDate(r.neededBy)) : ""],
              ["Images", r.imagesCount ? `${r.imagesCount} sent. Only our team can see them.` : ""],
              ["Deliver to", r.customer.city],
            ] as [string, string][]
          )
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-ink-muted">{k}</dt>
                <dd className="tnum">{v}</dd>
              </div>
            ))}
        </dl>
      </section>
    </div>
  );
}
