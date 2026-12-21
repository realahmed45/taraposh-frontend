"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Confirm, Empty, ListState, PageHeader } from "@/components/admin/ui";
import { Button, ButtonLink, buttonClass } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { call } from "@/lib/client";
import { pkDate, rs } from "@/lib/format";
import { useAction, useLoad } from "@/lib/admin/hooks";

interface CallRow {
  id: string;
  number: string;
  name: string;
  phone: string;
  phoneDisplay: string;
  city: string;
  total: number;
  createdAt: string;
  outcome: string;
  attempts: number;
  telUrl: string;
  waUrl: string;
}

type Outcome = "Confirmed on call" | "No answer" | "Call back later" | "Wrong number" | "Wants to cancel";

export default function CallListPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useLoad<{ orders: CallRow[] }>("/admin/orders/call-list");
  const act = useAction();
  const [ask, setAsk] = useState<{ row: CallRow; outcome: Outcome } | null>(null);
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(null);

  async function record(row: CallRow, outcome: Outcome) {
    setFailed(null);
    let message = "";
    const r = await act.run(`${row.id}:${outcome}`, async () => {
      try {
        return await call("/admin/orders/" + row.id + "/call-outcome", { body: { outcome } });
      } catch (e) {
        message = e instanceof Error ? e.message : "That didn't work. Please try again.";
        throw e;
      }
    });
    setAsk(null);
    if (r) {
      toast(outcome === "Confirmed on call" ? `${row.number} confirmed` : outcome === "Wants to cancel" || outcome === "Wrong number" ? `${row.number} cancelled` : `${row.number}: ${outcome.toLowerCase()} noted`);
    } else setFailed({ id: row.id, message });
    reload();
  }

  const rows = data?.orders ?? [];

  return (
    <>
      <PageHeader title="Call these" back="/admin/orders" backLabel="Orders" sub="Orders with no reply after two reminders. Call or message, then tap what happened." />
      <ListState
        loading={loading}
        error={error}
        onRetry={reload}
        hasData={!!data}
        isEmpty={rows.length === 0}
        empty={<Empty action={<ButtonLink href="/admin/orders" variant="secondary">See all orders</ButtonLink>}>Nobody to call right now. Orders appear here when a customer doesn&apos;t answer the confirmation messages.</Empty>}
      >
        <ul className="space-y-3">
          {rows.map((o) => {
            const busy = (x: Outcome) => act.busy === `${o.id}:${x}`;
            const any = act.busy !== null;
            return (
              <li key={o.id} className="rounded-lg border border-line bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-lg font-semibold">{o.name}</p>
                    <p className="tnum text-[15px]">
                      {o.phoneDisplay} · {o.city}
                    </p>
                    <p className="tnum text-sm text-ink-muted">
                      <Link href={`/admin/orders/${o.id}`} className="font-semibold text-raat underline underline-offset-2">
                        {o.number}
                      </Link>{" "}
                      · {rs(o.total)} · placed {pkDate(o.createdAt, true)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {o.attempts > 0 && <Badge>{o.attempts} {o.attempts === 1 ? "try" : "tries"}</Badge>}
                    {o.outcome && <Badge tone="warning">{o.outcome}</Badge>}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <a href={o.telUrl} className={buttonClass("night", "lg")}>
                    Call
                  </a>
                  <a href={o.waUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "lg")}>
                    WhatsApp
                  </a>
                </div>

                {failed?.id === o.id && <Notice tone="error" className="mt-3">{failed.message}</Notice>}

                <p className="mt-4 text-sm font-semibold">What happened?</p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <Button className="col-span-2 sm:col-span-1" loading={busy("Confirmed on call")} disabled={any} onClick={() => void record(o, "Confirmed on call")}>
                    Confirmed
                  </Button>
                  <Button variant="secondary" loading={busy("No answer")} disabled={any} onClick={() => void record(o, "No answer")}>
                    No answer
                  </Button>
                  <Button variant="secondary" loading={busy("Call back later")} disabled={any} onClick={() => void record(o, "Call back later")}>
                    Call back later
                  </Button>
                  <Button variant="danger" disabled={any} onClick={() => setAsk({ row: o, outcome: "Wants to cancel" })}>
                    Wants to cancel
                  </Button>
                  <Button variant="danger" disabled={any} onClick={() => setAsk({ row: o, outcome: "Wrong number" })}>
                    Wrong number
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </ListState>

      <Confirm
        open={!!ask}
        onClose={() => setAsk(null)}
        onConfirm={() => ask && void record(ask.row, ask.outcome)}
        title={ask ? `Cancel order ${ask.row.number}?` : "Cancel this order?"}
        confirmLabel="Cancel the order"
        loading={act.busy !== null}
      >
        {ask?.outcome === "Wrong number" ? <p>The order is cancelled and its stock goes back on sale. No message is sent, since the number is wrong.</p> : <p>The order is cancelled, its stock goes back on sale and the customer gets a cancellation message.</p>}
      </Confirm>
    </>
  );
}
