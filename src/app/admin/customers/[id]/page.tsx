"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Badge, Card, Confirm, Empty, ErrorState, Loading, PageHeader, PaymentBadge, Row, Stat, StatusBadge } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { formatPkMobile, pkDate, rs, waLink } from "@/lib/format";
import { useAction, useLoad } from "@/lib/admin/hooks";
import type { OrderStatus, PaymentStatus } from "@/lib/admin/labels";
import { useAdmin } from "@/lib/admin/session";

interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  ordersCount: number;
  deliveredCount: number;
  returnedCount: number;
  cancelledCount: number;
  totalSpent: number;
  notes: string;
  blocked: boolean;
  blockedReason: string;
  marketingOptIn?: { email: boolean; whatsapp: boolean };
  lastOrderAt?: string;
  createdAt?: string;
  deliverySuccess: number | null;
}

interface CustomerOrder {
  id: string;
  number: string;
  total: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  createdAt: string;
}

interface Detail {
  customer: Customer;
  orders: CustomerOrder[];
}

function NotesForm({ id, initial, onSaved }: { id: string; initial: string; onSaved: (notes: string) => void }) {
  const toast = useToast();
  const act = useAction();
  const [notes, setNotes] = useState(initial);
  async function save() {
    const ok = await act.run("notes", async () => {
      await call(`/admin/customers/${id}`, { method: "PUT", body: { notes } });
      return true;
    });
    if (ok) {
      onSaved(notes);
      toast("Notes saved");
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="space-y-3"
    >
      <Textarea label="Notes about this customer" hint="Only you and your team see this." rows={4} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} error={act.fields.notes} />
      {act.error && !act.fields.notes && <Notice tone="error">{act.error}</Notice>}
      <Button type="submit" variant="night" loading={act.busy === "notes"} loadingText="Saving…" disabled={notes === initial}>
        Save notes
      </Button>
    </form>
  );
}

export default function CustomerPage() {
  const { id } = useParams<{ id: string }>();
  const user = useAdmin();
  const router = useRouter();
  const toast = useToast();
  const { data, loading, error, reload, setData } = useLoad<Detail>(`/admin/customers/${id}`);
  const act = useAction();
  const [blockOpen, setBlockOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [unblockOpen, setUnblockOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (error && !data) {
    return (
      <>
        <PageHeader title="Customer" back="/admin/customers" backLabel="Customers" />
        <ErrorState message={error} onRetry={reload} />
      </>
    );
  }
  if (!data) {
    return (
      <>
        <PageHeader title="Customer" back="/admin/customers" backLabel="Customers" />
        <Loading rows={5} />
      </>
    );
  }

  const c = data.customer;

  async function setBlocked(blocked: boolean) {
    const ok = await act.run(blocked ? "block" : "unblock", async () => {
      await call(`/admin/customers/${id}`, { method: "PUT", body: blocked ? { blocked: true, blockedReason: reason.trim() } : { blocked: false, blockedReason: "" } });
      return true;
    });
    if (ok) {
      setData((d) => ({ ...d, customer: { ...d.customer, blocked, blockedReason: blocked ? reason.trim() : "" } }));
      setBlockOpen(false);
      setUnblockOpen(false);
      setReason("");
      toast(blocked ? "Customer blocked" : "Customer unblocked");
    }
  }

  async function remove() {
    const ok = await act.run("delete", async () => {
      await call(`/admin/customers/${id}`, { method: "DELETE" });
      return true;
    });
    if (ok) {
      toast("Customer's details deleted");
      router.replace("/admin/customers");
    }
  }

  return (
    <div className={loading ? "opacity-60" : undefined}>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {c.name || "No name"} {c.blocked && <Badge tone="error">Blocked</Badge>}
          </span>
        }
        back="/admin/customers"
        backLabel="Customers"
        sub={c.createdAt ? `Customer since ${pkDate(c.createdAt)}` : undefined}
      />

      {c.blocked && (
        <Notice tone="warning" title="This customer is blocked" className="mb-4">
          {c.blockedReason ? <p>Reason: {c.blockedReason}</p> : <p>No reason was written down.</p>}
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Delivery success" value={c.deliverySuccess === null ? "No parcels yet" : `${c.deliverySuccess}%`} hint="Delivered out of delivered and returned" />
        <Stat label="Total spent" value={rs(c.totalSpent)} />
        <Stat label="Orders" value={c.ordersCount} hint={`${c.deliveredCount} delivered`} />
        <Stat label="Returned or cancelled" value={`${c.returnedCount} / ${c.cancelledCount}`} hint="Returned / cancelled" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Details">
          <Row label="Phone">
            <span className="tnum">{formatPkMobile(c.phone)}</span>
          </Row>
          {c.email && <Row label="Email">{c.email}</Row>}
          {c.city && <Row label="City">{c.city}</Row>}
          {c.lastOrderAt && <Row label="Last order">{pkDate(c.lastOrderAt)}</Row>}
          {c.marketingOptIn && (
            <Row label="Wants offers">
              {[c.marketingOptIn.whatsapp && "WhatsApp", c.marketingOptIn.email && "Email"].filter(Boolean).join(", ") || "No"}
            </Row>
          )}
          {c.phone.startsWith("+92") && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <a href={`tel:${c.phone}`} className="inline-flex min-h-11 items-center justify-center rounded-md border border-raat/30 bg-white px-3 text-[15px] font-semibold hover:border-raat">
                Call
              </a>
              <a href={waLink(c.phone)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-md border border-raat/30 bg-white px-3 text-[15px] font-semibold hover:border-raat">
                WhatsApp
              </a>
            </div>
          )}
        </Card>

        <Card title="Notes">
          <NotesForm key={c.id} id={c.id} initial={c.notes ?? ""} onSaved={(notes) => setData((d) => ({ ...d, customer: { ...d.customer, notes } }))} />
        </Card>
      </div>

      <Card title="Order history" className="mt-4" pad={false}>
        {data.orders.length === 0 ? (
          <div className="p-4">
            <Empty>This customer has no orders on record.</Empty>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {data.orders.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`} className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 hover:bg-chaandi/50">
                  <span className="min-w-0">
                    <span className="tnum block font-semibold">{o.number}</span>
                    <span className="block text-sm text-ink-muted">{pkDate(o.createdAt)}</span>
                  </span>
                  <span className="flex flex-wrap items-center justify-end gap-2">
                    <StatusBadge status={o.orderStatus} />
                    <PaymentBadge status={o.paymentStatus} />
                    <span className="tnum font-semibold">{rs(o.total)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Block list and privacy" className="mt-4">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 basis-56 text-[15px] text-ink-muted">
              {c.blocked ? "Unblock to let this phone number order again." : "A blocked phone number can't place new orders. Use it for repeated refusals or fake orders."}
            </p>
            {c.blocked ? (
              <Button variant="secondary" onClick={() => { act.clear(); setUnblockOpen(true); }}>
                Unblock
              </Button>
            ) : (
              <Button variant="danger" onClick={() => { act.clear(); setBlockOpen(true); }}>
                Block this customer
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="min-w-0 flex-1 basis-56 text-[15px] text-ink-muted">If they ask what you hold about them, download everything as one file.</p>
            <a href={`/api/admin/customers/${c.id}/export`} download className="inline-flex min-h-11 items-center justify-center rounded-md border border-raat/30 bg-white px-5 text-[15px] font-semibold hover:border-raat">
              Export their data
            </a>
          </div>
          {user.role === "owner" && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p className="min-w-0 flex-1 basis-56 text-[15px] text-ink-muted">If they ask to be forgotten, erase their personal details. Order totals stay so your accounts still add up.</p>
              <Button variant="danger" onClick={() => { act.clear(); setDeleteOpen(true); }}>
                Delete on request
              </Button>
            </div>
          )}
        </div>
      </Card>

      <Dialog
        open={blockOpen}
        onClose={() => setBlockOpen(false)}
        title="Block this customer?"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setBlockOpen(false)} disabled={act.busy === "block"}>
              Keep as it is
            </Button>
            <Button variant="danger" loading={act.busy === "block"} onClick={() => void setBlocked(true)}>
              Block customer
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-[15px]">{formatPkMobile(c.phone)} will not be able to place new orders. You can unblock at any time.</p>
          <Input label="Reason" optional maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Refused three parcels" error={act.fields.blockedReason} />
          {act.error && !act.fields.blockedReason && <Notice tone="error">{act.error}</Notice>}
        </div>
      </Dialog>

      <Confirm open={unblockOpen} onClose={() => setUnblockOpen(false)} onConfirm={() => void setBlocked(false)} title="Unblock this customer?" confirmLabel="Unblock" danger={false} loading={act.busy === "unblock"} error={act.error}>
        <p>{formatPkMobile(c.phone)} will be able to order again.</p>
      </Confirm>

      <Confirm open={deleteOpen} onClose={() => setDeleteOpen(false)} onConfirm={() => void remove()} title="Delete this customer's details?" confirmLabel="Delete their details" loading={act.busy === "delete"} error={act.error}>
        <p>This can&apos;t be undone. It erases:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>their name, phone, email, address and notes</li>
          <li>the same details on their finished orders</li>
          <li>the messages sent to them</li>
        </ul>
        <p>Order totals stay, without a name, so your reports still add up. Open orders must be finished or cancelled first.</p>
      </Confirm>
    </div>
  );
}
