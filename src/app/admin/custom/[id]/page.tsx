"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { MeasurementsTable } from "@/components/admin/orders/ItemNotes";
import { Badge, Card, ErrorState, Loading, PageHeader, PaymentBadge, Row, StatusBadge } from "@/components/admin/ui";
import { Button, ButtonLink, buttonClass } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { call } from "@/lib/client";
import { dayToDate } from "@/lib/custom";
import { cx, pkDate, rs } from "@/lib/format";
import { CUSTOM_STATUS_LABEL, CUSTOM_STATUS_TONE, dueText } from "@/lib/admin/custom";
import type { CustomDetail } from "@/lib/admin/custom";
import { toInt, useAction, useLoad } from "@/lib/admin/hooks";
import { MESSAGE_STATUS_LABEL, MESSAGE_STATUS_TONE, humanize } from "@/lib/admin/labels";
import type { OrderMessage } from "@/lib/admin/types";

const OTHER = "other";

export default function CustomRequestPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const act = useAction();
  const { data, error, loading, reload } = useLoad<CustomDetail>(`/admin/custom-requests/${id}`);
  const [dialog, setDialog] = useState<null | "decline" | { image: number } | "sketch">(null);
  // quote form: null until typed, so it starts from what is saved
  const [quote, setQuote] = useState<{ price: string; deposit: string; makingDays: string; expiryDays: string; note: string } | null>(null);
  const [sketch, setSketch] = useState<File | null>(null);
  const [removeSketch, setRemoveSketch] = useState(false);
  const [local, setLocal] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [otherReason, setOtherReason] = useState("");
  const sketchInput = useRef<HTMLInputElement>(null);

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Loading rows={6} />;

  const { request: r, can, order, links } = data;
  const base = `/admin/custom-requests/${r.id}`;
  const busy = act.busy;
  const saved = r.quote;
  const q = quote ?? {
    price: saved.price != null ? String(saved.price) : "",
    deposit: saved.price != null && saved.deposit != null && saved.deposit < saved.price + saved.deliveryFee ? String(saved.deposit) : "",
    makingDays: saved.makingDays != null ? String(saved.makingDays) : "",
    expiryDays: String(data.defaults.quoteExpiryDays),
    note: saved.note ?? "",
  };
  const setQ = (k: keyof typeof q) => (e: { target: { value: string } }) => {
    setQuote({ ...q, [k]: e.target.value });
    if (local[k]) setLocal((x) => ({ ...x, [k]: "" }));
  };
  const fieldErr = (k: string) => local[k] ?? act.fields[k] ?? null;

  async function doIt(name: string, fn: () => Promise<unknown>, done: string) {
    const ok = await act.run(name, async () => {
      await fn();
      return true;
    });
    if (ok) {
      toast(done);
      setDialog(null);
    }
    reload();
    return !!ok;
  }

  async function sendQuote(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const price = toInt(q.price);
    const deposit = q.deposit.trim() === "" ? null : toInt(q.deposit);
    const makingDays = toInt(q.makingDays);
    const expiryDays = toInt(q.expiryDays);
    if (price === null || price < 1) errs.price = "Enter the price in whole rupees.";
    if (q.deposit.trim() !== "" && (deposit === null || deposit < 1)) errs.deposit = "Enter the deposit in whole rupees, or leave it empty for full payment.";
    if (makingDays === null || makingDays < 1 || makingDays > 120) errs.makingDays = "Enter the making time in days, 1 to 120.";
    if (expiryDays === null || expiryDays < 1 || expiryDays > 30) errs.expiryDays = "Enter 1 to 30 days.";
    if (sketch && sketch.size > 15 * 1024 * 1024) errs.sketch = "That image is over 15 MB. Choose a smaller one.";
    setLocal(errs);
    if (Object.keys(errs).length) return;
    const form = new FormData();
    form.append("price", String(price));
    if (deposit !== null) form.append("deposit", String(deposit));
    form.append("makingDays", String(makingDays));
    form.append("expiryDays", String(expiryDays));
    form.append("note", q.note.trim());
    if (sketch) form.append("sketch", sketch, sketch.name || "sketch.jpg");
    else if (removeSketch) form.append("removeSketch", "1");
    const ok = await doIt("quote", () => call(`${base}/quote`, { form }), "Quote sent to the customer");
    if (ok) {
      setQuote(null);
      setSketch(null);
      setRemoveSketch(false);
      if (sketchInput.current) sketchInput.current.value = "";
    }
  }

  async function decline() {
    const text = reason === OTHER ? otherReason.trim() : reason;
    if (text.length < 3) {
      setLocal({ reason: "Choose a reason, or write one, so the customer knows why." });
      return;
    }
    setLocal({});
    await doIt("decline", () => call(`${base}/decline`, { body: { reason: text } }), "Request declined. The customer has been told.");
  }

  const set = [r.design.shape?.name, r.design.length?.name, r.design.finish?.name].filter(Boolean).join(" · ");
  const total = saved.price != null ? saved.price + saved.deliveryFee : null;
  const hasSavedSketch = r.hasSketch && !removeSketch && !sketch;

  return (
    <div className={cx(loading && "opacity-70")} aria-busy={loading || undefined}>
      <PageHeader title={<span className="tnum">{r.number}</span>} back="/admin/custom" backLabel="Custom requests" sub={`Sent ${pkDate(r.createdAt, true)} · ${r.customer.name}, ${r.customer.city}`} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Badge tone={CUSTOM_STATUS_TONE[r.status]}>{CUSTOM_STATUS_LABEL[r.status]}</Badge>
        {r.neededBy && <Badge>Needed by {pkDate(dayToDate(r.neededBy))}</Badge>}
        {r.dueAt && ["paid", "making"].includes(r.status) && <Badge tone="warning">{dueText(r.dueAt)}</Badge>}
      </div>

      {error && <Notice tone="error" className="mb-4">{error}</Notice>}
      {act.error && !dialog && <Notice tone="error" className="mb-4">{act.error}</Notice>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {/* ---------- What to do next ---------- */}
          {can.quote && (
            <Card title={r.status === "new" ? "Send a quote" : r.status === "expired" ? "Quote again" : "Change the quote"}>
              {r.status === "quoted" && saved.expiresAt && (
                <Notice tone="info" className="mb-4">
                  Sent {pkDate(saved.sentAt, true)}: {rs(total)} in {saved.makingDays} days, open until {pkDate(saved.expiresAt, true)}. Sending again replaces it and restarts the time.
                </Notice>
              )}
              {r.status === "expired" && (
                <Notice tone="warning" className="mb-4">
                  The last quote ran out without an answer. Send it again to give the customer a fresh link and more time.
                </Notice>
              )}
              <form onSubmit={sendQuote} noValidate className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Price of the set (Rs)" inputMode="numeric" value={q.price} onChange={setQ("price")} error={fieldErr("price")} hint={`Delivery to ${r.customer.city} is added for the customer by itself.`} />
                  <Input label="Deposit to pay now (Rs)" optional inputMode="numeric" value={q.deposit} onChange={setQ("deposit")} error={fieldErr("deposit")} hint="Leave empty for full payment in advance. With a deposit, the rest is collected on delivery." />
                  <Input label="Making time (days)" inputMode="numeric" value={q.makingDays} onChange={setQ("makingDays")} error={fieldErr("makingDays")} hint="Counted from the day you approve the payment." />
                  <Input label="Quote stays open (days)" inputMode="numeric" value={q.expiryDays} onChange={setQ("expiryDays")} error={fieldErr("expiryDays")} />
                </div>
                <Textarea label="Note for the customer" optional rows={2} maxLength={500} value={q.note} onChange={setQ("note")} error={fieldErr("note")} hint="For example, what you changed from their idea and why." />
                <div>
                  <label htmlFor="sketch" className="mb-1.5 flex items-baseline justify-between gap-3 text-sm font-semibold">
                    <span>Sketch or mock-up</span>
                    <span className="text-xs font-normal text-ink-muted">Optional</span>
                  </label>
                  {hasSavedSketch && (
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <Button variant="secondary" onClick={() => setDialog("sketch")}>
                        View the sketch you sent
                      </Button>
                      <Button variant="ghost" onClick={() => setRemoveSketch(true)}>
                        Remove it
                      </Button>
                    </div>
                  )}
                  {removeSketch && !sketch && (
                    <p className="mb-2 text-sm text-ink-muted">
                      The sketch will be removed when you send.{" "}
                      <button type="button" className="min-h-11 font-semibold text-raat underline underline-offset-2" onClick={() => setRemoveSketch(false)}>
                        Keep it
                      </button>
                    </p>
                  )}
                  <input
                    ref={sketchInput}
                    id="sketch"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                    onChange={(e) => { setSketch(e.target.files?.[0] ?? null); setLocal((x) => ({ ...x, sketch: "" })); }}
                    aria-invalid={!!fieldErr("sketch") || undefined}
                    className="block w-full rounded-md border border-line bg-white text-sm file:mr-3 file:min-h-12 file:border-0 file:bg-raat file:px-4 file:font-semibold file:text-white"
                  />
                  {fieldErr("sketch") ? (
                    <p role="alert" className="mt-1.5 text-sm text-error">
                      {fieldErr("sketch")}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-sm text-ink-muted">One image. Only this customer sees it, on their quote page.</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" loading={busy === "quote"} disabled={busy !== null}>
                    {r.status === "new" ? "Send quote" : "Send the new quote"}
                  </Button>
                  {can.decline && (
                    <Button variant="danger" disabled={busy !== null} onClick={() => { act.clear(); setLocal({}); setReason(""); setOtherReason(""); setDialog("decline"); }}>
                      Decline
                    </Button>
                  )}
                </div>
              </form>
            </Card>
          )}

          {r.status === "accepted" && order && (
            <Card title="Waiting for the payment">
              <p className="text-[15px] text-ink-muted">
                The customer accepted the quote. {order.paymentSubmitted ? "They have shared a payment: check it on the order and approve it." : `They still need to send ${rs(order.advanceAmount)}.`} Making can start once the payment is approved.
              </p>
              <ButtonLink href={`/admin/orders/${order.id}`} className="mt-4">
                {order.paymentSubmitted ? "Check the payment" : "Open the order"}
              </ButtonLink>
            </Card>
          )}

          {(can.startMaking || can.ready) && (
            <Card title={can.startMaking ? "Paid: ready for you to make" : "You're making this set"}>
              <p className="text-[15px] text-ink-muted">
                {r.dueAt ? `Due ${pkDate(r.dueAt)} (${dueText(r.dueAt).toLowerCase()}).` : ""} {can.startMaking ? "Tap when you begin." : "Tap when it is finished. The customer is told, and the order can then be packed and dispatched."}
              </p>
              <div className="mt-4">
                {can.startMaking ? (
                  <Button variant="night" loading={busy === "start"} disabled={busy !== null} onClick={() => void doIt("start", () => call(`${base}/start-making`, { method: "POST" }), "Making started")}>
                    Start making
                  </Button>
                ) : (
                  <Button loading={busy === "ready"} disabled={busy !== null} onClick={() => void doIt("ready", () => call(`${base}/ready`, { method: "POST" }), "Ready to pack. The customer has been told.")}>
                    Ready to pack
                  </Button>
                )}
              </div>
            </Card>
          )}

          {r.status === "ready" && order && (
            <Card title="Ready to pack">
              <p className="text-[15px] text-ink-muted">The set is made. Pack it and dispatch it from the order, like any other.</p>
              <ButtonLink href={`/admin/orders/${order.id}`} className="mt-4">
                Pack and dispatch
              </ButtonLink>
            </Card>
          )}

          {r.status === "declined" && (
            <Notice tone="info" title="Declined">
              {r.declineReason || "No reason was saved."}
            </Notice>
          )}

          {/* ---------- The design ---------- */}
          <Card title="What they asked for">
            <p className="whitespace-pre-wrap text-[15px]">{r.design.description}</p>
            <div className="mt-3 divide-y divide-line border-t border-line">
              {set && <Row label="Shape, length, finish">{set}</Row>}
              {r.design.colours.length > 0 && <Row label="Colours">{r.design.colours.join(", ")}</Row>}
              {r.design.vibe && <Row label="Vibe">{r.design.vibe}</Row>}
              {r.size.kind === "standard" && <Row label="Size">{r.size.standard}</Row>}
              <Row label="Needed by">{r.neededBy ? pkDate(dayToDate(r.neededBy)) : "No fixed date"}</Row>
            </div>
            {r.size.kind === "measurements" && r.size.measurements.length === 10 && <MeasurementsTable m={r.size.measurements} />}

            <h3 className="mt-5 font-sans text-xs font-semibold uppercase tracking-wide text-ink-muted">Reference images</h3>
            {r.imagesCount === 0 ? (
              <p className="mt-1 text-sm text-ink-muted">The customer didn&apos;t add any.</p>
            ) : (
              <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {Array.from({ length: r.imagesCount }, (_, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => setDialog({ image: i })} className="block w-full overflow-hidden rounded-md border border-line bg-chaandi" aria-label={`Open reference image ${i + 1} of ${r.imagesCount}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- private image, served only to a signed-in admin */}
                      <img src={`/api${base}/images/${i}`} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-sm text-ink-muted">These images are private: they only open here, for your team.</p>
          </Card>

          <Card title="Messages">
            {data.messages.length === 0 ? (
              <p className="text-ink-muted">No messages yet. Every email and WhatsApp about this request will be listed here.</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.messages.map((m) => (
                  <MessageRow key={m.id} m={m} busy={busy} onMarkSent={() => void doIt(`sent:${m.id}`, () => call(`/admin/orders/messages/${m.id}/manual-sent`, { method: "POST" }), "Marked as sent")} onResend={() => void doIt(`resend:${m.id}`, () => call(`/admin/orders/messages/${m.id}/resend`, { method: "POST" }), "Sending again")} />
                ))}
              </ul>
            )}
            {order && <p className="mt-3 text-sm text-ink-muted">Messages after the quote was accepted are on the order.</p>}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card title="Customer">
            <p className="text-[15px] font-semibold">{r.customer.name}</p>
            <p className="tnum text-[15px]">{links.phoneDisplay}</p>
            {r.customer.email && <p className="break-all text-[15px]">{r.customer.email}</p>}
            <p className="mt-2 whitespace-pre-wrap text-[15px] text-ink-muted">
              {r.customer.address}
              {"\n"}
              {r.customer.city}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={links.tel} className={buttonClass("secondary")}>
                Call
              </a>
              <a href={links.whatsapp} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}>
                WhatsApp
              </a>
            </div>
          </Card>

          {saved.price != null && total != null && (
            <Card title="Quote">
              <Row label="Price">
                <span className="tnum">{rs(saved.price)}</span>
              </Row>
              <Row label="Delivery">
                <span className="tnum">{saved.deliveryFee ? rs(saved.deliveryFee) : "Free"}</span>
              </Row>
              <Row label="Total">
                <span className="tnum font-semibold">{rs(total)}</span>
              </Row>
              <Row label="Paid in advance">
                <span className="tnum">{rs(Math.min(total, saved.deposit ?? total))}</span>
              </Row>
              {saved.deposit != null && saved.deposit < total && (
                <Row label="On delivery">
                  <span className="tnum">{rs(total - saved.deposit)}</span>
                </Row>
              )}
              <Row label="Making time">{saved.makingDays} days</Row>
              {saved.sentAt && <Row label="Sent">{pkDate(saved.sentAt, true)}</Row>}
              {r.status === "quoted" && saved.expiresAt && <Row label="Open until">{pkDate(saved.expiresAt, true)}</Row>}
              {r.hasSketch && !can.quote && (
                <Button variant="secondary" className="mt-2" onClick={() => setDialog("sketch")}>
                  View the sketch
                </Button>
              )}
            </Card>
          )}

          {order && (
            <Card title="Order">
              <Link href={`/admin/orders/${order.id}`} className="tnum inline-flex min-h-11 items-center text-lg font-semibold text-raat underline underline-offset-2">
                {order.number}
              </Link>
              <div className="mt-1 flex flex-wrap gap-2">
                <StatusBadge status={order.orderStatus} />
                <PaymentBadge status={order.paymentStatus} />
              </div>
              <p className="mt-2 text-sm text-ink-muted">Payment, packing, dispatch and delivery are handled on the order.</p>
            </Card>
          )}
        </div>
      </div>

      <Dialog
        open={dialog === "decline"}
        onClose={() => setDialog(null)}
        title="Decline this request?"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setDialog(null)} disabled={busy !== null}>
              Keep it
            </Button>
            <Button variant="danger" loading={busy === "decline"} onClick={() => void decline()}>
              Decline and tell the customer
            </Button>
          </div>
        }
      >
        <fieldset className="space-y-2">
          <legend className="mb-2 text-[15px] text-ink-muted">The customer is sent this reason and invited to send a different idea.</legend>
          {[...data.declineReasons, OTHER].map((x) => (
            <label key={x} className={cx("flex min-h-12 cursor-pointer items-start gap-3 rounded-md border bg-white px-3.5 py-3 text-[15px]", reason === x ? "border-raat ring-2 ring-raat/15" : "border-line")}>
              <input type="radio" name="reason" className="mt-1 size-4 shrink-0 accent-[var(--color-raat)]" checked={reason === x} onChange={() => { setReason(x); setLocal({}); }} />
              <span>{x === OTHER ? "Another reason" : x}</span>
            </label>
          ))}
        </fieldset>
        {reason === OTHER && <Textarea label="Your reason" rows={2} maxLength={300} value={otherReason} onChange={(e) => setOtherReason(e.target.value)} className="mt-3" />}
        {(local.reason || act.fields.reason || act.error) && <Notice tone="error" className="mt-3">{local.reason ?? act.fields.reason ?? act.error}</Notice>}
      </Dialog>

      <Dialog open={typeof dialog === "object" && dialog !== null} onClose={() => setDialog(null)} title={typeof dialog === "object" && dialog !== null ? `Reference image ${dialog.image + 1} of ${r.imagesCount}` : "Reference image"} wide>
        {typeof dialog === "object" && dialog !== null && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- private image, served only to a signed-in admin */}
            <img src={`/api${base}/images/${dialog.image}`} alt={`Reference image ${dialog.image + 1} from the customer`} className="mx-auto max-h-[70dvh] w-auto max-w-full" />
            {r.imagesCount > 1 && (
              <div className="mt-3 flex justify-between gap-2">
                <Button variant="secondary" disabled={dialog.image === 0} onClick={() => setDialog({ image: dialog.image - 1 })}>
                  Previous
                </Button>
                <Button variant="secondary" disabled={dialog.image >= r.imagesCount - 1} onClick={() => setDialog({ image: dialog.image + 1 })}>
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </Dialog>

      <Dialog open={dialog === "sketch"} onClose={() => setDialog(null)} title="Your sketch" wide>
        {dialog === "sketch" && (
          // eslint-disable-next-line @next/next/no-img-element -- private image, served only to a signed-in admin
          <img src={`/api${base}/sketch?v=${saved.round}`} alt="The sketch sent with the quote" className="mx-auto max-h-[70dvh] w-auto max-w-full" />
        )}
      </Dialog>
    </div>
  );
}

function MessageRow({ m, busy, onMarkSent, onResend }: { m: OrderMessage; busy: string | null; onMarkSent: () => void; onResend: () => void }) {
  const [openText, setOpenText] = useState(false);
  const channel = m.channel === "email" ? "Email" : "WhatsApp";
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">
            {humanize(m.template)} <span className="font-normal text-ink-muted">· {channel} to {m.audience === "owner" ? "you" : "customer"}</span>
          </p>
          <p className="tnum break-all text-sm text-ink-muted">
            {m.to} · {pkDate(m.sentAt ?? m.createdAt, true)}
            {m.isMock ? " · test mode" : ""}
          </p>
        </div>
        <Badge tone={MESSAGE_STATUS_TONE[m.status] ?? "neutral"}>{MESSAGE_STATUS_LABEL[m.status] ?? humanize(m.status)}</Badge>
      </div>
      {m.subject && <p className="mt-1 text-[15px]">{m.subject}</p>}
      {m.error && <p className="mt-1 text-sm text-error">{m.error}</p>}
      {m.text && (
        <>
          <button type="button" aria-expanded={openText} onClick={() => setOpenText((v) => !v)} className="mt-1 min-h-11 text-sm font-semibold text-raat underline underline-offset-2">
            {openText ? "Hide the message" : "Read the message"}
          </button>
          {openText && <p className="whitespace-pre-wrap rounded-md bg-chaandi px-3 py-2 text-[15px]">{m.text}</p>}
        </>
      )}
      {(m.status === "manual_pending" || m.status === "failed" || m.status === "bounced") && (
        <div className="mt-2 flex flex-wrap gap-2">
          {m.status === "manual_pending" && m.waFallbackUrl && (
            <a href={m.waFallbackUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("primary")}>
              Send on WhatsApp
            </a>
          )}
          {(m.status === "manual_pending" || m.status === "failed") && (
            <Button variant="secondary" loading={busy === `sent:${m.id}`} disabled={busy !== null} onClick={onMarkSent}>
              Mark sent
            </Button>
          )}
          <Button variant="ghost" loading={busy === `resend:${m.id}`} disabled={busy !== null} onClick={onResend}>
            Send again
          </Button>
        </div>
      )}
    </li>
  );
}
