"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { EditCustomerDialog, EditItemsDialog, ReasonDialog } from "@/components/admin/orders/Dialogs";
import { ItemNotes, MeasurementsTable } from "@/components/admin/orders/ItemNotes";
import { Badge, Card, Confirm, ErrorState, Loading, PageHeader, PaymentBadge, Row, StatusBadge, Thumb } from "@/components/admin/ui";
import { Button, ButtonLink, buttonClass } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { call } from "@/lib/client";
import { cx, formatPkMobile, pkDate, rs } from "@/lib/format";
import { toInt, useAction, useLoad } from "@/lib/admin/hooks";
import { MESSAGE_STATUS_LABEL, MESSAGE_STATUS_TONE, METHOD_LABEL, PAYMENT_LABEL, SOURCE_LABEL, STATUS_LABEL, humanize } from "@/lib/admin/labels";
import type { OrderStatus, PaymentStatus } from "@/lib/admin/labels";
import type { OrderDetail, OrderEvent, OrderMessage } from "@/lib/admin/types";

const BEFORE_DISPATCH: OrderStatus[] = ["pending_confirmation", "confirmed", "packed"];
const AFTER_LABEL: Partial<Record<OrderStatus, string>> = { out_for_delivery: "Out for delivery", delivered: "Delivered", returning: "Returning", returned: "Returned" };

function eventText(e: OrderEvent) {
  const parts: string[] = [];
  if (e.toStatus && e.toStatus !== e.fromStatus) parts.push(STATUS_LABEL[e.toStatus as OrderStatus] ?? humanize(e.toStatus));
  if (e.toPayment && e.toPayment !== e.fromPayment) parts.push(`Payment: ${PAYMENT_LABEL[e.toPayment as PaymentStatus] ?? humanize(e.toPayment)}`);
  if (!parts.length) parts.push(humanize(e.type));
  return parts.join(" · ");
}

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { data, error, loading, reload } = useLoad<OrderDetail>(`/admin/orders/${id}`);
  const act = useAction();

  const [courier, setCourier] = useState("");
  const [tracking, setTracking] = useState("");
  const [note, setNote] = useState("");
  const [refund, setRefund] = useState("");
  const [dialog, setDialog] = useState<null | "items" | "customer" | "cancel" | "reject" | "screenshot">(null);
  const [confirmTo, setConfirmTo] = useState<OrderStatus | null>(null);
  const [inspect, setInspect] = useState<{ itemId: string; title: string } | null>(null);
  const [localErr, setLocalErr] = useState<Record<string, string>>({});

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Loading rows={6} label="Loading the order" />;

  const { order, nextStatuses, messages, events, customer, links } = data;
  const base = `/admin/orders/${order._id}`;
  const status = order.orderStatus;
  const editable = BEFORE_DISPATCH.includes(status);
  const packing = status === "confirmed" || status === "packed";
  const allPacked = order.items.every((i) => i.packed);
  const advance = order.paymentMethod !== "cod";
  const canCancel = nextStatuses.includes("cancelled");
  const afterDispatch = nextStatuses.filter((s) => s in AFTER_LABEL);
  const toInspect = order.items.filter((i) => i.inspection === "pending");

  /** Run one change, then reload the order so every panel shows the truth. */
  async function doIt(name: string, fn: () => Promise<unknown>, done: string) {
    const r = await act.run(name, async () => {
      await fn();
      return true;
    });
    if (r) {
      toast(done);
      setDialog(null);
      setConfirmTo(null);
      setInspect(null);
    }
    reload();
    return !!r;
  }

  const transition = (to: OrderStatus, extra: Record<string, unknown> = {}) => call(`${base}/transition`, { body: { to, expectFrom: status, ...extra } });

  async function dispatch(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!courier.trim()) errs.courier = "Enter the courier.";
    if (tracking.trim().length < 3) errs.trackingNumber = "Enter the tracking number.";
    setLocalErr(errs);
    if (Object.keys(errs).length) return;
    await doIt("dispatch", () => call(`${base}/dispatch`, { body: { courier: courier.trim(), trackingNumber: tracking.trim(), expectFrom: status } }), "Dispatched. The customer has been told.");
  }

  async function addNote(e: FormEvent) {
    e.preventDefault();
    if (!note.trim()) return;
    if (await doIt("note", () => call(`${base}/notes`, { body: { text: note.trim() } }), "Note added")) setNote("");
  }

  async function markRefunded(e: FormEvent) {
    e.preventDefault();
    const amount = refund.trim() === "" ? order.total : toInt(refund);
    if (amount === null || amount < 0) {
      setLocalErr({ refund: "Enter the amount in whole rupees." });
      return;
    }
    setLocalErr({});
    await doIt("refund", () => call(`${base}/transition`, { body: { payment: "refunded", refundAmount: amount } }), "Marked as refunded");
  }

  const busy = act.busy;
  const fieldErr = (k: string) => localErr[k] ?? act.fields[k] ?? null;

  return (
    <div className={cx(loading && "opacity-70")} aria-busy={loading || undefined}>
      <PageHeader
        title={<span className="tnum">{order.number}</span>}
        back="/admin/orders"
        backLabel="Orders"
        sub={`Placed ${pkDate(order.createdAt, true)} · ${SOURCE_LABEL[order.source] ?? order.source}`}
        actions={
          <>
            <ButtonLink href={`${base}/print?doc=slip`} variant="secondary">
              Packing slip
            </ButtonLink>
            <ButtonLink href={`${base}/print?doc=label`} variant="secondary">
              Address label
            </ButtonLink>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <StatusBadge status={status} />
        <PaymentBadge status={order.paymentStatus} />
        <Badge>{METHOD_LABEL[order.paymentMethod]}</Badge>
        {order.isDemo && <Badge>Demo order</Badge>}
        {customer?.blocked && <Badge tone="error">Blocked customer</Badge>}
      </div>

      {order.customRequestId && (
        <Notice tone={order.customReady || !packing ? "info" : "warning"} title="Custom order" className="mb-4">
          <p>
            {status === "pending_confirmation"
              ? `Made from an accepted quote. The customer pays ${rs(order.advanceAmount ?? order.total)} in advance${order.codAmount > 0 ? ` and ${rs(order.codAmount)} on delivery` : ""}.`
              : packing && !order.customReady
                ? "This set is still being made. It can be packed and dispatched once you tap Ready to pack on the request."
                : packing
                  ? "The set is made and ready to pack."
                  : "Made from a custom request."}
          </p>
          <Link href={`/admin/custom/${order.customRequestId}`} className="mt-1 inline-flex min-h-11 items-center font-semibold text-raat underline underline-offset-2">
            Open the custom request
          </Link>
        </Notice>
      )}

      {error && <Notice tone="error" className="mb-4">{error}</Notice>}
      {act.error && !dialog && !confirmTo && !inspect && <Notice tone="error" className="mb-4">{act.error}</Notice>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {/* ---------- What to do next ---------- */}
          {status === "pending_confirmation" && !advance && (
            <Card title="Waiting for the customer to confirm">
              <p className="text-[15px] text-ink-muted">Reminders go out by themselves. If you have spoken to the customer, confirm it here.</p>
              {order.callList?.added && <Notice tone="warning" className="mt-3">No reply after two reminders. This order is on the call list{order.callList.outcome ? ` (last call: ${order.callList.outcome})` : ""}.</Notice>}
              <div className="mt-4 flex flex-wrap gap-2">
                <Button loading={busy === "confirm"} disabled={busy !== null} onClick={() => void doIt("confirm", () => transition("confirmed", { note: "Confirmed by admin" }), "Order confirmed")}>
                  Confirm order
                </Button>
                {canCancel && (
                  <Button variant="danger" disabled={busy !== null} onClick={() => { act.clear(); setDialog("cancel"); }}>
                    Cancel order
                  </Button>
                )}
              </div>
            </Card>
          )}

          {status === "pending_confirmation" && advance && (
            <Card title="Advance payment">
              {order.payment?.submittedAt ? (
                <>
                  <Row label="Sent">{pkDate(order.payment.submittedAt, true)}</Row>
                  <Row label="Transaction ID">
                    <span className="tnum select-all">{order.payment.transactionId || "Not given"}</span>
                  </Row>
                  <Row label="Should be">
                    <span className="tnum font-semibold">{rs(order.advanceAmount ?? order.total)}</span>
                  </Row>
                  {order.payment.screenshotKey ? (
                    <Button variant="secondary" className="mt-2" onClick={() => setDialog("screenshot")}>
                      View payment screenshot
                    </Button>
                  ) : (
                    <p className="mt-2 text-sm text-ink-muted">No screenshot was attached.</p>
                  )}
                  <p className="mt-3 text-sm text-ink-muted">Check your {METHOD_LABEL[order.paymentMethod]} account for this amount before you approve.</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button loading={busy === "approve"} disabled={busy !== null} onClick={() => void doIt("approve", () => call(`${base}/payment/approve`, { method: "POST" }), "Payment approved. Order confirmed.")}>
                      Approve payment
                    </Button>
                    <Button variant="secondary" disabled={busy !== null} onClick={() => { act.clear(); setDialog("reject"); }}>
                      Reject payment
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-[15px] text-ink-muted">The customer has not sent the payment details yet. They have a link to do it.</p>
                  {order.payment?.rejectReason && <Notice tone="warning" className="mt-3" title="You asked them to fix">{order.payment.rejectReason}</Notice>}
                </>
              )}
              {canCancel && (
                <Button variant="danger" className="mt-4" disabled={busy !== null} onClick={() => { act.clear(); setDialog("cancel"); }}>
                  Cancel order
                </Button>
              )}
            </Card>
          )}

          {packing && (
            <Card title="Pack this order">
              <p className="text-sm text-ink-muted">Tick each piece as it goes in the parcel, then enter the courier details.</p>
              <ul className="mt-2 divide-y divide-line">
                {order.items.map((i) => (
                  <li key={i._id}>
                    <label className="flex min-h-16 cursor-pointer items-center gap-3 py-2">
                      <input
                        type="checkbox"
                        className="size-6 shrink-0 accent-success"
                        checked={i.packed}
                        disabled={busy !== null}
                        onChange={(e) => void doIt(`pack:${i._id}`, () => call(`${base}/items/${i._id}/packed`, { body: { packed: e.target.checked } }), e.target.checked ? "Ticked" : "Unticked")}
                      />
                      <Thumb src={i.image} size={44} />
                      <span className="min-w-0 flex-1">
                        <span className={cx("block font-semibold", i.packed && "text-ink-muted line-through")}>{i.title}</span>
                        <span className="tnum block text-sm text-ink-muted">
                          {i.variantLabel ? `${i.variantLabel} · ` : ""}
                          {i.sku}
                        </span>
                        <ItemNotes item={i} />
                      </span>
                      <span className="tnum shrink-0 rounded-full bg-chaandi px-3 py-1 font-semibold">× {i.qty}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <form onSubmit={dispatch} noValidate className="mt-4 space-y-4 border-t border-line pt-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Courier" placeholder="e.g. TCS, Leopards, M&P" value={courier} onChange={(e) => setCourier(e.target.value)} error={fieldErr("courier")} autoComplete="off" />
                  <Input label="Tracking number" value={tracking} onChange={(e) => setTracking(e.target.value)} error={fieldErr("trackingNumber")} autoComplete="off" autoCapitalize="characters" />
                </div>
                {!allPacked && <p className="text-sm text-ink-muted">Tick every piece to dispatch.</p>}
                {order.codAmount > 0 && (
                  <p className="tnum text-[15px]">
                    Cash to collect: <span className="font-semibold">{rs(order.codAmount)}</span>
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" size="lg" disabled={!allPacked || busy !== null} loading={busy === "dispatch"} loadingText="Dispatching…">
                    Dispatched
                  </Button>
                  {nextStatuses.includes("packed") && (
                    <Button variant="secondary" size="lg" disabled={!allPacked || busy !== null} loading={busy === "packed"} onClick={() => void doIt("packed", () => transition("packed"), "Marked as packed")}>
                      Packed, waiting for courier
                    </Button>
                  )}
                </div>
              </form>
              {canCancel && (
                <Button variant="danger" className="mt-4" disabled={busy !== null} onClick={() => { act.clear(); setDialog("cancel"); }}>
                  Cancel order
                </Button>
              )}
            </Card>
          )}

          {afterDispatch.length > 0 && !packing && (
            <Card title="Where is the parcel now?">
              {order.courier?.trackingNumber && (
                <p className="text-[15px]">
                  {order.courier.name} · <span className="tnum select-all font-semibold">{order.courier.trackingNumber}</span>
                  {order.courier.trackingUrl && (
                    <>
                      {" · "}
                      <a href={order.courier.trackingUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-raat underline underline-offset-2">
                        Track
                      </a>
                    </>
                  )}
                </p>
              )}
              {data.courierIsManual && <p className="mt-1 text-sm text-ink-muted">The courier is not connected yet, so tap each step yourself. The customer is messaged every time.</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                {afterDispatch.map((s) =>
                  s === "returning" || s === "returned" ? (
                    <Button key={s} variant="secondary" disabled={busy !== null} onClick={() => { act.clear(); setConfirmTo(s); }}>
                      {AFTER_LABEL[s]}
                    </Button>
                  ) : (
                    <Button key={s} variant={s === "delivered" ? "primary" : "night"} loading={busy === s} disabled={busy !== null} onClick={() => void doIt(s, () => transition(s), `Marked ${STATUS_LABEL[s].toLowerCase()}`)}>
                      {AFTER_LABEL[s]}
                    </Button>
                  ),
                )}
              </div>
            </Card>
          )}

          {toInspect.length > 0 && (
            <Card title="Inspect the returned pieces">
              <p className="text-sm text-ink-muted">Returned pieces stay off sale until you decide. Put back only what is fit to sell.</p>
              <ul className="mt-2 divide-y divide-line">
                {toInspect.map((i) => (
                  <li key={i._id} className="flex flex-wrap items-center gap-3 py-3">
                    <Thumb src={i.image} size={44} />
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="font-semibold">{i.title}</p>
                      <p className="tnum text-sm text-ink-muted">
                        {i.variantLabel ? `${i.variantLabel} · ` : ""}
                        {i.sku} · × {i.qty}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="night" loading={busy === `restock:${i._id}`} disabled={busy !== null} onClick={() => void doIt(`restock:${i._id}`, () => call(`${base}/items/${i._id}/inspect`, { body: { outcome: "restocked" } }), "Back on sale")}>
                        Put back on sale
                      </Button>
                      <Button variant="danger" disabled={busy !== null} onClick={() => { act.clear(); setInspect({ itemId: i._id, title: i.title }); }}>
                        Write off
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {order.paymentStatus === "refund_due" && (
            <Card title="Refund due">
              <p className="text-[15px] text-ink-muted">Send the money back to the customer, then record it here.</p>
              <form onSubmit={markRefunded} noValidate className="mt-3 flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1 basis-40">
                  <Input label="Amount refunded (Rs)" inputMode="numeric" placeholder={String(order.total)} value={refund} onChange={(e) => setRefund(e.target.value)} error={fieldErr("refund") ?? fieldErr("refundAmount")} hint={`Leave empty for the full ${rs(order.total)}`} />
                </div>
                <Button type="submit" className="min-h-12" loading={busy === "refund"} disabled={busy !== null}>
                  Mark refunded
                </Button>
              </form>
            </Card>
          )}

          {status === "cancelled" && (
            <Notice tone="error" title="This order was cancelled">
              {order.cancelReason || "No reason was recorded."}
            </Notice>
          )}

          {order.exchangeRequests.length > 0 && (
            <Card title="Exchange requests">
              <ul className="divide-y divide-line">
                {order.exchangeRequests.map((x) => (
                  <li key={x._id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">{x.reason}</p>
                      <Badge tone={x.status === "requested" ? "warning" : x.status === "declined" ? "error" : "success"}>{humanize(x.status)}</Badge>
                    </div>
                    {x.details && <p className="mt-1 whitespace-pre-wrap text-[15px]">{x.details}</p>}
                    <p className="mt-1 text-sm text-ink-muted">Asked {pkDate(x.createdAt, true)}</p>
                    {(x.status === "requested" || x.status === "approved") && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {x.status === "requested" && (
                          <>
                            <Button variant="night" loading={busy === `ex:${x._id}:approved`} disabled={busy !== null} onClick={() => void doIt(`ex:${x._id}:approved`, () => call(`${base}/exchange/${x._id}`, { body: { status: "approved" } }), "Exchange approved")}>
                              Approve exchange
                            </Button>
                            <Button variant="secondary" loading={busy === `ex:${x._id}:declined`} disabled={busy !== null} onClick={() => void doIt(`ex:${x._id}:declined`, () => call(`${base}/exchange/${x._id}`, { body: { status: "declined" } }), "Exchange declined")}>
                              Decline
                            </Button>
                          </>
                        )}
                        {x.status === "approved" && (
                          <Button variant="night" loading={busy === `ex:${x._id}:completed`} disabled={busy !== null} onClick={() => void doIt(`ex:${x._id}:completed`, () => call(`${base}/exchange/${x._id}`, { body: { status: "completed" } }), "Exchange completed")}>
                            Exchange completed
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-ink-muted">Tell the customer your answer on WhatsApp. These buttons only record it.</p>
            </Card>
          )}

          {/* ---------- Pieces and money ---------- */}
          <Card title="Pieces" actions={editable ? <Button variant="secondary" disabled={busy !== null} onClick={() => { act.clear(); setDialog("items"); }}>Edit pieces</Button> : undefined}>
            <ul className="divide-y divide-line">
              {order.items.map((i) => (
                <li key={i._id} className="flex items-center gap-3 py-2.5">
                  <Thumb src={i.image} size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{i.title}</p>
                    <p className="tnum text-sm text-ink-muted">
                      {i.variantLabel ? `${i.variantLabel} · ` : ""}
                      {i.sku} · {rs(i.unitPrice)} × {i.qty}
                    </p>
                    <ItemNotes item={i} />
                    {i.inspection !== "none" && <Badge tone={i.inspection === "pending" ? "warning" : i.inspection === "restocked" ? "success" : "error"} className="mt-1">{i.inspection === "pending" ? "To inspect" : i.inspection === "restocked" ? "Back on sale" : "Written off"}</Badge>}
                  </div>
                  <span className="tnum shrink-0 font-semibold">{rs(i.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <div className="tnum mt-2 border-t border-line pt-2">
              <Row label="Pieces">{rs(order.subtotal)}</Row>
              {order.discount > 0 && <Row label={order.coupon?.code ? `Coupon ${order.coupon.code}` : "Discount"}>− {rs(order.discount)}</Row>}
              {order.advanceDiscount > 0 && <Row label="Advance payment discount">− {rs(order.advanceDiscount)}</Row>}
              <Row label="Delivery">{order.deliveryFee === 0 ? "Free" : rs(order.deliveryFee)}</Row>
              <Row label="Total">
                <span className="text-lg font-semibold">{rs(order.total)}</span>
              </Row>
              <Row label="Cash to collect at the door">{rs(order.codAmount)}</Row>
              {(order.payment?.refundedAmount ?? 0) > 0 && <Row label="Refunded">{rs(order.payment?.refundedAmount)}</Row>}
            </div>
          </Card>

          {/* ---------- Messages ---------- */}
          <Card title="Messages">
            {messages.length === 0 ? (
              <p className="text-ink-muted">No messages yet. Every email, WhatsApp and alert for this order will be listed here.</p>
            ) : (
              <ul className="divide-y divide-line">
                {messages.map((m) => (
                  <MessageRow key={m.id} m={m} busy={busy} onMarkSent={() => void doIt(`sent:${m.id}`, () => call(`/admin/orders/messages/${m.id}/manual-sent`, { method: "POST" }), "Marked as sent")} onResend={() => void doIt(`resend:${m.id}`, () => call(`/admin/orders/messages/${m.id}/resend`, { method: "POST" }), "Sending again")} />
                ))}
              </ul>
            )}
          </Card>

          {/* ---------- Timeline ---------- */}
          <Card title="Timeline">
            {events.length === 0 ? (
              <p className="text-ink-muted">Every change to this order will be recorded here.</p>
            ) : (
              <ol className="relative space-y-4 border-l border-line pl-5">
                {events.map((e) => (
                  <li key={e._id} className="relative">
                    <span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full bg-sona" aria-hidden="true" />
                    <p className="font-semibold">{eventText(e)}</p>
                    {e.note && <p className="whitespace-pre-wrap text-[15px]">{e.note}</p>}
                    <p className="text-sm text-ink-muted">
                      {pkDate(e.createdAt, true)} · {e.actor === "system" ? "Automatic" : e.actor === "customer" ? "Customer" : e.actor}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        {/* ---------- Side column ---------- */}
        <div className="min-w-0 space-y-4">
          <Card title="Customer" actions={editable ? <Button variant="secondary" size="sm" className="min-h-11" disabled={busy !== null} onClick={() => { act.clear(); setDialog("customer"); }}>Edit</Button> : undefined}>
            <p className="text-lg font-semibold">{order.customer.name}</p>
            <p className="tnum">{formatPkMobile(order.customer.phone)}</p>
            {order.customer.email && <p className="break-all text-[15px]">{order.customer.email}</p>}
            <p className="mt-2 whitespace-pre-wrap text-[15px]">
              {order.customer.address}
              {order.customer.landmark ? `\nNear ${order.customer.landmark}` : ""}
              {`\n${order.customer.city}`}
            </p>
            {order.customer.note && <Notice className="mt-3" title="Note from the customer">{order.customer.note}</Notice>}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <a href={links.tel} className={buttonClass("night")}>
                Call
              </a>
              <a href={links.whatsapp} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}>
                WhatsApp
              </a>
            </div>
            {customer && (
              <div className="tnum mt-3 border-t border-line pt-2 text-[15px]">
                <Row label="Orders">{customer.ordersCount}</Row>
                <Row label="Delivered">{customer.deliveredCount}</Row>
                <Row label="Returned">{customer.returnedCount}</Row>
                <Row label="Cancelled">{customer.cancelledCount}</Row>
                {customer.notes && <p className="mt-2 whitespace-pre-wrap rounded-md bg-chaandi px-3 py-2 text-sm">{customer.notes}</p>}
                {customer.measurements?.length === 10 && (
                  <MeasurementsTable m={customer.measurements} title={`Latest measurements on file${customer.measurementsAt ? `, sent ${pkDate(customer.measurementsAt)}` : ""} (width, mm)`} />
                )}
                <Link href={`/admin/customers/${customer.id}`} className="mt-2 inline-flex min-h-11 items-center font-semibold text-raat underline underline-offset-2">
                  Open customer
                </Link>
              </div>
            )}
          </Card>

          <Card title="Notes">
            {order.notes.length === 0 ? (
              <p className="text-sm text-ink-muted">Notes are only seen by your team.</p>
            ) : (
              <ul className="space-y-3">
                {order.notes.map((n) => (
                  <li key={n._id}>
                    <p className="whitespace-pre-wrap text-[15px]">{n.text}</p>
                    <p className="text-sm text-ink-muted">
                      {n.by} · {pkDate(n.at, true)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={addNote} className="mt-3 space-y-2">
              <Textarea label="Add a note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} error={act.fields.text} />
              <Button type="submit" variant="secondary" loading={busy === "note"} disabled={busy !== null || !note.trim()}>
                Add note
              </Button>
            </form>
          </Card>

          {(order.tracking?.utmSource || order.tracking?.utmCampaign) && (
            <Card title="Where they came from">
              {order.tracking.utmSource && <Row label="Source">{order.tracking.utmSource}</Row>}
              {order.tracking.utmMedium && <Row label="Medium">{order.tracking.utmMedium}</Row>}
              {order.tracking.utmCampaign && <Row label="Campaign">{order.tracking.utmCampaign}</Row>}
            </Card>
          )}
        </div>
      </div>

      {/* ---------- Dialogs ---------- */}
      {dialog === "items" && <EditItemsDialog order={order} open onClose={() => setDialog(null)} onSaved={() => { setDialog(null); toast("Pieces updated"); reload(); }} />}
      {dialog === "customer" && <EditCustomerDialog order={order} open onClose={() => setDialog(null)} onSaved={() => { setDialog(null); toast("Details updated"); reload(); }} />}

      {dialog === "cancel" && (
        <ReasonDialog
          open
          onClose={() => setDialog(null)}
          title={`Cancel order ${order.number}?`}
          label="Reason"
          hint="Kept on the order for your records."
          confirmLabel="Cancel the order"
          loading={busy === "cancel"}
          error={act.error}
          onConfirm={(reason) => void doIt("cancel", () => transition("cancelled", { cancelReason: reason }), "Order cancelled")}
        >
          <p className="text-[15px]">The reserved stock goes back on sale and the customer gets a cancellation message. This can&apos;t be undone.{order.paymentStatus === "paid" ? " The payment will be marked as refund due." : ""}</p>
        </ReasonDialog>
      )}

      {dialog === "reject" && (
        <ReasonDialog
          open
          onClose={() => setDialog(null)}
          title="Reject this payment?"
          label="What should the customer fix?"
          hint="They see this text and can send the payment again."
          confirmLabel="Reject payment"
          required
          loading={busy === "reject"}
          error={act.error ?? act.fields.reason}
          onConfirm={(reason) => void doIt("reject", () => call(`${base}/payment/reject`, { body: { reason } }), "Payment rejected. The customer has been asked to fix it.")}
        />
      )}

      <Dialog open={dialog === "screenshot"} onClose={() => setDialog(null)} title="Payment screenshot" wide>
        {dialog === "screenshot" && (
          // eslint-disable-next-line @next/next/no-img-element -- private image served by the admin API
          <img src={`/api${base}/payment/screenshot`} alt={`Payment screenshot for order ${order.number}`} className="mx-auto max-h-[70dvh] w-auto max-w-full" />
        )}
      </Dialog>

      <Confirm
        open={confirmTo !== null}
        onClose={() => setConfirmTo(null)}
        onConfirm={() => confirmTo && void doIt(confirmTo, () => transition(confirmTo), `Marked ${STATUS_LABEL[confirmTo].toLowerCase()}`)}
        title={confirmTo === "returned" ? "Has the parcel come back to you?" : "Is the parcel coming back?"}
        confirmLabel={confirmTo ? `Mark ${STATUS_LABEL[confirmTo].toLowerCase()}` : "Confirm"}
        loading={busy === confirmTo}
        error={act.error}
      >
        {confirmTo === "returned" ? <p>The pieces wait for your inspection before they go back on sale. Any money already taken is marked as refund due. This can&apos;t be undone.</p> : <p>The customer is told the parcel is on its way back to us.</p>}
      </Confirm>

      <Confirm
        open={inspect !== null}
        onClose={() => setInspect(null)}
        onConfirm={() => inspect && void doIt(`writeoff:${inspect.itemId}`, () => call(`${base}/items/${inspect.itemId}/inspect`, { body: { outcome: "written_off" } }), "Written off")}
        title="Write this piece off?"
        confirmLabel="Write off"
        loading={busy !== null}
        error={act.error}
      >
        <p>{inspect?.title} will not go back on sale and its cost counts against profit. This can&apos;t be undone.</p>
      </Confirm>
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
