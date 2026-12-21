"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice } from "@/components/ui/Field";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import { call, errorMessage } from "@/lib/client";
import { cx, pkDate } from "@/lib/format";

interface OutboxMessage {
  id: string;
  audience: "customer" | "owner";
  channel: "email" | "whatsapp" | "telegram";
  template: string;
  to: string;
  subject: string;
  text: string;
  hasHtml: boolean;
  status: string;
  error: string;
  isMock: boolean;
  createdAt: string;
  orderId: string | null;
  orderNumber?: string;
  orderStatus?: string;
  orderLink: string | null;
}
interface ScheduledJob {
  id: string;
  type: string;
  runAt: string;
  payload: unknown;
}
interface OutboxData {
  messages: OutboxMessage[];
  scheduled: ScheduledJob[];
}

type Channel = "all" | "email" | "whatsapp" | "telegram";
const CHANNELS: { value: Channel; label: string }[] = [
  { value: "all", label: "All" },
  { value: "email", label: "Email" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "telegram", label: "Telegram" },
];

function words(s: string) {
  const t = s.replace(/[_-]+/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function statusClass(status: string) {
  if (["sent", "delivered", "read", "manual_done"].includes(status)) return "bg-success-bg text-success";
  if (["failed", "bounced", "complained"].includes(status)) return "bg-error-bg text-error";
  if (status === "manual_pending") return "bg-warning-bg text-warning";
  return "bg-chaandi text-ink";
}

export function Outbox({ backend }: { backend: string }) {
  return (
    <ToastProvider>
      <OutboxInner backend={backend} />
    </ToastProvider>
  );
}

function OutboxInner({ backend }: { backend: string }) {
  const toast = useToast();
  const [data, setData] = useState<OutboxData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [channel, setChannel] = useState<Channel>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<OutboxMessage | null>(null);
  const [replies, setReplies] = useState<Record<string, string>>({});

  useEffect(() => {
    let alive = true;
    call<OutboxData>("/dev/outbox")
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => {
        if (alive) setError(errorMessage(e));
      })
      .finally(() => {
        if (alive) setRefreshing(false);
      });
    return () => {
      alive = false;
    };
  }, [tick]);

  const reload = useCallback(() => {
    setRefreshing(true);
    setTick((t) => t + 1);
  }, []);

  async function act(name: string, fn: () => Promise<string>) {
    if (busy) return;
    setBusy(name);
    try {
      toast(await fn());
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  }

  const runJobs = () =>
    act("jobs", async () => {
      const r = await call<{ ran: number }>("/dev/run-jobs?all=1", { method: "POST" });
      return r.ran === 0 ? "Nothing was waiting to run" : `Ran ${r.ran} job${r.ran === 1 ? "" : "s"}, including scheduled reminders`;
    });

  const failNext = (ch: "email" | "whatsapp" | "telegram") =>
    act(`fail:${ch}`, async () => {
      await call("/dev/fail-next", { method: "POST", body: { channel: ch, times: 1 } });
      return `The next ${ch === "email" ? "email" : `${words(ch)} message`} will fail`;
    });

  const simulate = (m: OutboxMessage, action: "confirm" | "cancel" | "whatsapp_reply") =>
    act(`${action}:${m.id}`, async () => {
      if (!m.orderId) return "This message has no order";
      const text = (replies[m.id] ?? "yes").trim() || "yes";
      await call("/dev/simulate", { method: "POST", body: { orderId: m.orderId, action, ...(action === "whatsapp_reply" ? { text } : {}) } });
      const n = m.orderNumber ?? "the order";
      return action === "confirm" ? `Customer confirmed ${n}` : action === "cancel" ? `Customer cancelled ${n}` : `Customer replied "${text}" about ${n}`;
    });

  const messages = (data?.messages ?? []).filter((m) => channel === "all" || m.channel === channel);

  return (
    <main className="container-page py-6">
      <header className="mb-5">
        <p className="mb-1 inline-block rounded-full bg-warning-bg px-2.5 py-0.5 text-xs font-semibold text-warning">Development only</p>
        <h1 className="text-[26px] sm:text-3xl">Outbox</h1>
        <p className="mt-1 max-w-2xl text-sm text-ink-muted">Every email and message the shop would send, newest first. Nothing here reaches a real customer while the connections are in mock mode. This page does not exist on the live site.</p>
      </header>

      <section aria-label="Tools" className="mb-5 rounded-lg border border-line bg-white p-4">
        <div className="flex flex-wrap gap-2">
          <Button loading={busy === "jobs"} loadingText="Running…" disabled={!!busy} onClick={() => void runJobs()}>
            Run scheduled jobs now
          </Button>
          <Button variant="secondary" loading={busy === "fail:email"} disabled={!!busy} onClick={() => void failNext("email")}>
            Make the next email fail
          </Button>
          <Button variant="secondary" loading={busy === "fail:whatsapp"} disabled={!!busy} onClick={() => void failNext("whatsapp")}>
            Make the next WhatsApp fail
          </Button>
          <Button variant="secondary" loading={busy === "fail:telegram"} disabled={!!busy} onClick={() => void failNext("telegram")}>
            Make the next Telegram fail
          </Button>
          <Button variant="ghost" loading={refreshing} loadingText="Refreshing…" onClick={reload}>
            Refresh
          </Button>
        </div>
        <p className="mt-2 text-sm text-ink-muted">Running scheduled jobs also sends reminders that are due later, as if time had passed.</p>
      </section>

      <div role="group" aria-label="Channel" className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {CHANNELS.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-pressed={channel === c.value}
            onClick={() => setChannel(c.value)}
            className={cx("min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold", channel === c.value ? "border-raat bg-raat text-white" : "border-line bg-white text-ink hover:border-raat")}
          >
            {c.label}
            {data && <span className="tnum ml-1.5 opacity-75">{c.value === "all" ? data.messages.length : data.messages.filter((m) => m.channel === c.value).length}</span>}
          </button>
        ))}
      </div>

      {error && (
        <Notice tone="error" title="We couldn't load the outbox" className="mb-4">
          <p>{error}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={reload}>
            Try again
          </Button>
        </Notice>
      )}

      {!data && !error && (
        <div role="status" aria-label="Loading" className="space-y-2.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-md bg-raat/[0.06]" />
          ))}
        </div>
      )}

      {data && messages.length === 0 && (
        <div className="rounded-lg border border-dashed border-line bg-white px-5 py-10 text-center">
          <p className="mx-auto max-w-md text-ink-muted">
            {data.messages.length === 0 ? "No messages yet. Place a test order in the shop and its emails and WhatsApp messages will appear here." : "No messages on this channel yet. Choose All to see the others."}
          </p>
          {data.messages.length === 0 && (
            <a href="/" className="mt-4 inline-flex min-h-11 items-center rounded-md bg-rani px-5 font-semibold text-white hover:bg-rani-pressed" target="_blank" rel="noopener noreferrer">
              Open the shop
            </a>
          )}
        </div>
      )}

      {data && messages.length > 0 && (
        <ul className={cx("space-y-3", refreshing && "opacity-60")}>
          {messages.map((m) => (
            <li key={m.id} className="rounded-lg border border-line bg-white p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-raat px-2.5 py-0.5 text-xs font-semibold text-white">{words(m.channel)}</span>
                <span className="rounded-full bg-chaandi px-2.5 py-0.5 text-xs font-semibold">{m.audience === "owner" ? "To the owner" : "To the customer"}</span>
                <span className={cx("rounded-full px-2.5 py-0.5 text-xs font-semibold", statusClass(m.status))}>{words(m.status)}</span>
                {m.isMock && <span className="rounded-full bg-warning-bg px-2.5 py-0.5 text-xs font-semibold text-warning">Mock</span>}
                <span className="tnum ml-auto text-sm text-ink-muted">{pkDate(m.createdAt, true)}</span>
              </div>
              <p className="mt-2 font-semibold">{m.subject || words(m.template)}</p>
              <p className="break-all text-sm text-ink-muted">
                {m.template} · to {m.to}
                {m.orderNumber ? ` · order ${m.orderNumber} (${words(m.orderStatus ?? "")})` : ""}
              </p>
              {m.error && <p className="mt-1 break-words text-sm text-error">{m.error}</p>}
              {m.channel !== "email" && m.text && <p className="mt-2 whitespace-pre-wrap break-words rounded-md bg-chaandi px-3 py-2 text-sm">{m.text}</p>}

              <div className="mt-3 flex flex-wrap gap-2">
                {(m.channel === "email" || m.hasHtml) && (
                  <Button variant="secondary" onClick={() => setPreview(m)}>
                    Preview
                  </Button>
                )}
                {m.orderLink && (
                  <a href={m.orderLink} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-md px-4 text-[15px] font-semibold text-raat hover:bg-raat/5">
                    Customer&apos;s order page
                  </a>
                )}
                {m.orderId && (
                  <a href={`/admin/orders/${m.orderId}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-md px-4 text-[15px] font-semibold text-raat hover:bg-raat/5">
                    Order in admin
                  </a>
                )}
              </div>

              {m.orderId && m.audience === "customer" && (
                <div className="mt-3 border-t border-line pt-3">
                  <p className="mb-2 text-sm font-semibold">Pretend to be the customer</p>
                  <div className="flex flex-wrap items-end gap-2">
                    <Button variant="secondary" loading={busy === `confirm:${m.id}`} disabled={!!busy} onClick={() => void simulate(m, "confirm")}>
                      Customer confirms
                    </Button>
                    <Button variant="secondary" loading={busy === `cancel:${m.id}`} disabled={!!busy} onClick={() => void simulate(m, "cancel")}>
                      Customer cancels
                    </Button>
                    <div className="flex min-w-0 flex-1 basis-64 items-end gap-2">
                      <div className="min-w-0 flex-1">
                        <Input label="WhatsApp reply" value={replies[m.id] ?? "yes"} maxLength={200} onChange={(e) => setReplies((r) => ({ ...r, [m.id]: e.target.value }))} className="min-h-11" />
                      </div>
                      <Button variant="secondary" loading={busy === `whatsapp_reply:${m.id}`} disabled={!!busy} onClick={() => void simulate(m, "whatsapp_reply")}>
                        Customer replies on WhatsApp
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {data && (
        <section className="mt-8">
          <h2 className="mb-2 text-xl">Scheduled jobs</h2>
          {data.scheduled.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line bg-white px-5 py-6 text-center text-ink-muted">Nothing is scheduled. Reminders and follow-ups will be listed here after an order is placed.</p>
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line bg-white px-4">
              {data.scheduled.map((j) => (
                <li key={j.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5 text-[15px]">
                  <span className="min-w-0 break-words font-semibold">{words(j.type)}</span>
                  <span className="tnum text-sm text-ink-muted">Runs {pkDate(j.runAt, true)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <Dialog open={!!preview} onClose={() => setPreview(null)} title={preview?.subject || (preview ? words(preview.template) : "Preview")} wide>
        {preview && (
          <>
            <p className="mb-3 break-all text-sm text-ink-muted">
              To {preview.to} · {pkDate(preview.createdAt, true)}
            </p>
            <iframe title={`Preview of ${preview.subject || preview.template}`} sandbox="" src={`${backend}/api/dev/outbox/${preview.id}/html`} className="h-[70dvh] w-full rounded-md border border-line bg-white" />
          </>
        )}
      </Dialog>
    </main>
  );
}
