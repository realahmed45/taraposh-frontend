"use client";

import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Badge, Card, Confirm, Empty, ErrorState, ListState, Loading, PageHeader, Row } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { pkDate, timeAgo } from "@/lib/format";
import { useAction, useLoad } from "@/lib/admin/hooks";
import { MESSAGE_STATUS_LABEL, MESSAGE_STATUS_TONE, humanize } from "@/lib/admin/labels";
import { useAdmin } from "@/lib/admin/session";

interface FailedJob {
  id: string;
  type: string;
  error: string;
  attempts: number;
  finishedAt: string | null;
}
interface ManualMessage {
  id: string;
  orderId: string | null;
  to: string;
  template: string;
  text: string;
  waFallbackUrl: string;
  createdAt: string;
}
interface FailedMessage {
  id: string;
  orderId: string | null;
  channel: string;
  audience: string;
  to: string;
  template: string;
  status: string;
  error: string;
  createdAt: string;
}
interface SystemData {
  worker: { lastSeen: string | null; ok: boolean };
  queue: { dueNow: number; running: number };
  failedJobs: FailedJob[];
  messages: { channel: string; status: string; count: number }[];
  manualMessages: ManualMessage[];
  failedMessages: FailedMessage[];
  lastBackup: { name: string; bytes: number; at: string; store: string } | null;
  lastDailySummary: { date?: string; at?: string } | null;
  backups: { name: string; size: number; at: string | null }[];
  integrations: Record<string, string>;
}
interface TestEmails {
  to: string;
  provider: string;
  sent: number;
  failed: number;
  results: { template: string; ok: boolean; error?: string }[];
}
interface AuditEntry {
  _id: string;
  actor: string;
  action: string;
  target: string;
  createdAt: string;
}

const INTEGRATION_LABEL: Record<string, string> = {
  email: "Email",
  whatsapp: "WhatsApp",
  storage: "Photo storage",
  backup: "Backups",
  metaCapi: "Meta Conversions API",
};

function size(bytes: number) {
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function isMock(v: string) {
  const t = v.toLowerCase();
  return t === "" || t.startsWith("mock") || t === "none" || t === "off" || t === "manual";
}

export default function SystemPage() {
  const me = useAdmin();
  const toast = useToast();
  const { data, loading, error, reload } = useLoad<SystemData>("/admin/system");
  const act = useAction();
  const [dismiss, setDismiss] = useState<FailedJob | null>(null);
  const [testTo, setTestTo] = useState("");
  const [testEmails, setTestEmails] = useState<TestEmails | null>(null);
  const [inlineError, setInlineError] = useState<{ where: string; message: string } | null>(null);
  const [restoreName, setRestoreName] = useState<string | null>(null);
  const [restoreWord, setRestoreWord] = useState("");
  const [restored, setRestored] = useState<{ from: string; safetyBackup: string } | null>(null);

  async function go<R>(name: string, where: string, fn: () => Promise<R>): Promise<R | undefined> {
    setInlineError(null);
    try {
      const r = await act.run(name, async () => {
        try {
          return await fn();
        } catch (e) {
          setInlineError({ where, message: e instanceof Error ? e.message : "That didn't work. Please try again." });
          throw e;
        }
      });
      return r;
    } catch {
      return undefined;
    }
  }

  async function retry(j: FailedJob) {
    const r = await go(`retry:${j.id}`, "jobs", () => call<{ ok: boolean }>(`/admin/system/jobs/${j.id}/retry`, { method: "POST" }));
    if (r) {
      toast(r.ok ? "Trying that job again" : "That job was already retried");
      reload();
    }
  }
  async function retryAll() {
    const r = await go("retry-all", "jobs", () => call<{ retried: number }>("/admin/system/jobs/retry-all", { method: "POST" }));
    if (r) {
      toast(`Trying ${r.retried} job${r.retried === 1 ? "" : "s"} again`);
      reload();
    }
  }
  async function doDismiss() {
    if (!dismiss) return;
    const r = await go("dismiss", "dismiss", () => call(`/admin/system/jobs/${dismiss.id}`, { method: "DELETE" }));
    if (r !== undefined) {
      toast("Job dismissed");
      setDismiss(null);
      reload();
    }
  }
  async function markSent(m: ManualMessage) {
    const r = await go(`sent:${m.id}`, "manual", () => call<{ ok: boolean }>(`/admin/orders/messages/${m.id}/manual-sent`, { method: "POST" }));
    if (r) {
      toast("Marked as sent");
      reload();
    }
  }
  async function resend(m: FailedMessage) {
    const r = await go(`resend:${m.id}`, "failed", () => call(`/admin/orders/messages/${m.id}/resend`, { method: "POST" }));
    if (r !== undefined) {
      toast("Sending it again");
      reload();
    }
  }
  async function backup() {
    const r = await go("backup", "backup", () => call<{ name: string; bytes: number; collections: number }>("/admin/system/backup", { method: "POST" }));
    if (r) {
      toast(`Backup saved (${size(r.bytes)})`);
      reload();
    }
  }
  function askRestore(name: string) {
    setInlineError(null);
    setRestoreWord("");
    setRestoreName(name);
  }
  async function doRestore() {
    if (!restoreName || restoreWord !== "RESTORE") return;
    const from = restoreName;
    const r = await go("restore", "restore", () => call<{ collections: number; documents: number; safetyBackup: string }>("/admin/system/restore", { method: "POST", body: { name: from, confirm: restoreWord } }));
    if (r) {
      setRestoreName(null);
      setRestoreWord("");
      setRestored({ from, safetyBackup: r.safetyBackup });
      toast("Backup restored");
      reload();
    }
  }
  async function sendTestEmails() {
    const to = testTo.trim();
    if (to && !/^\S+@\S+\.\S+$/.test(to)) {
      setInlineError({ where: "emails", message: "Enter an email address, or leave it empty to use your own." });
      return;
    }
    const r = await go("emails", "emails", () => call<TestEmails>("/admin/system/test-emails", { method: "POST", body: to ? { to } : {} }));
    if (r) {
      setTestEmails(r);
      toast(r.failed ? `${r.sent} sent, ${r.failed} failed` : `${r.sent} test emails sent to ${r.to}`, r.failed ? "error" : "success");
      reload();
    }
  }
  const errAt = (where: string) => (inlineError?.where === where ? <Notice tone="error" className="mb-3">{inlineError.message}</Notice> : null);

  if (!data) {
    return (
      <>
        <PageHeader title="System health" />
        {error ? <ErrorState message={error} onRetry={reload} /> : <Loading rows={6} />}
      </>
    );
  }

  const channels = [...new Set(data.messages.map((m) => m.channel))].sort();
  const statuses = [...new Set(data.messages.map((m) => m.status))];
  const count = (c: string, s: string) => data.messages.find((m) => m.channel === c && m.status === s)?.count ?? 0;

  return (
    <>
      <PageHeader
        title="System health"
        sub="The quiet machinery behind the shop: messages, scheduled jobs and backups."
        actions={
          <Button variant="secondary" loading={loading} loadingText="Refreshing…" onClick={reload}>
            Refresh
          </Button>
        }
      />
      {error && <Notice tone="error" className="mb-4">{error}</Notice>}

      <div className="space-y-5">
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Background worker">
            <Notice tone={data.worker.ok ? "success" : "error"} title={data.worker.ok ? "Running" : "Not running"}>
              {data.worker.ok
                ? "Messages, reminders and scheduled jobs are going out."
                : "Messages and reminders are waiting. Start the worker on the server, then refresh this page."}
            </Notice>
            <div className="mt-3">
              <Row label="Last seen">{data.worker.lastSeen ? `${timeAgo(data.worker.lastSeen)} (${pkDate(data.worker.lastSeen, true)})` : "Never"}</Row>
              <Row label="Jobs due now"><span className="tnum">{data.queue.dueNow}</span></Row>
              <Row label="Jobs running"><span className="tnum">{data.queue.running}</span></Row>
              <Row label="Last daily summary">{data.lastDailySummary?.at ? pkDate(data.lastDailySummary.at, true) : "Not sent yet"}</Row>
            </div>
          </Card>

          <Card title="Connections">
            <p className="mb-2 text-sm text-ink-muted">Mock means nothing leaves this computer: messages are saved and shown, not really sent.</p>
            {Object.entries(data.integrations).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-3 py-1.5 text-[15px]">
                <span className="text-ink-muted">{INTEGRATION_LABEL[k] ?? humanize(k)}</span>
                <Badge tone={isMock(String(v)) ? "warning" : "success"}>{isMock(String(v)) ? String(v) || "Off" : `Live: ${v}`}</Badge>
              </div>
            ))}
          </Card>
        </div>

        <Card
          title={`Failed jobs (${data.failedJobs.length})`}
          actions={
            data.failedJobs.length > 1 ? (
              <Button variant="secondary" loading={act.busy === "retry-all"} loadingText="Retrying…" onClick={() => void retryAll()}>
                Retry all
              </Button>
            ) : undefined
          }
        >
          {errAt("jobs")}
          {data.failedJobs.length === 0 ? (
            <Empty>Nothing has failed. Jobs that give up after several tries will be listed here with a Retry button.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {data.failedJobs.map((j) => (
                <li key={j.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-semibold">{humanize(j.type)}</p>
                    <p className="break-words text-sm text-error">{j.error || "No error message was recorded."}</p>
                    <p className="tnum text-sm text-ink-muted">
                      Tried {j.attempts} time{j.attempts === 1 ? "" : "s"}
                      {j.finishedAt ? ` · gave up ${pkDate(j.finishedAt, true)}` : ""}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="secondary" loading={act.busy === `retry:${j.id}`} loadingText="Retrying…" onClick={() => void retry(j)}>
                      Retry
                    </Button>
                    <Button variant="ghost" onClick={() => { setInlineError(null); setDismiss(j); }}>
                      Dismiss
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={`Messages to send by hand (${data.manualMessages.length})`}>
          {errAt("manual")}
          {data.manualMessages.length === 0 ? (
            <Empty>All caught up. WhatsApp messages that could not go out on their own will wait here for one tap.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {data.manualMessages.map((m) => (
                <li key={m.id} className="py-3">
                  <p className="font-semibold">
                    {humanize(m.template)} <span className="tnum font-normal text-ink-muted">to {m.to}</span>
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words rounded-md bg-chaandi px-3 py-2 text-sm">{m.text}</p>
                  <p className="mt-1 text-sm text-ink-muted">{pkDate(m.createdAt, true)}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {m.waFallbackUrl && (
                      <ButtonLink href={m.waFallbackUrl} external>
                        Send on WhatsApp
                      </ButtonLink>
                    )}
                    <Button variant="secondary" loading={act.busy === `sent:${m.id}`} onClick={() => void markSent(m)}>
                      Mark sent
                    </Button>
                    {m.orderId && (
                      <ButtonLink href={`/admin/orders/${m.orderId}`} variant="ghost">
                        Open order
                      </ButtonLink>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={`Messages that failed this week (${data.failedMessages.length})`}>
          {errAt("failed")}
          {data.failedMessages.length === 0 ? (
            <Empty>No failed messages in the last 7 days. Emails that bounce or fail will be listed here.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {data.failedMessages.map((m) => (
                <li key={m.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-semibold">
                      {humanize(m.template)} <Badge tone={MESSAGE_STATUS_TONE[m.status] ?? "error"} className="ml-1">{MESSAGE_STATUS_LABEL[m.status] ?? humanize(m.status)}</Badge>
                    </p>
                    <p className="break-all text-sm text-ink-muted">
                      {humanize(m.channel)} to {m.audience === "owner" ? "you" : "the customer"} · {m.to} · {pkDate(m.createdAt, true)}
                    </p>
                    {m.error && <p className="break-words text-sm text-error">{m.error}</p>}
                  </div>
                  <div className="flex gap-2">
                    {m.status !== "complained" && (
                      <Button variant="secondary" loading={act.busy === `resend:${m.id}`} loadingText="Sending…" onClick={() => void resend(m)}>
                        Resend
                      </Button>
                    )}
                    {m.orderId && (
                      <ButtonLink href={`/admin/orders/${m.orderId}`} variant="ghost">
                        Open order
                      </ButtonLink>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Messages in the last 7 days">
          {data.messages.length === 0 ? (
            <Empty>No messages yet. Counts by channel and status will appear here once orders come in.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="tnum w-full min-w-[360px] text-left text-[15px]">
                <thead>
                  <tr className="border-b border-line text-sm text-ink-muted">
                    <th scope="col" className="py-2 pr-3 font-semibold">Status</th>
                    {channels.map((c) => (
                      <th key={c} scope="col" className="px-3 py-2 text-right font-semibold">{humanize(c)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {statuses.map((s) => (
                    <tr key={s} className="border-b border-line last:border-0">
                      <th scope="row" className="py-2 pr-3 font-normal">
                        <Badge tone={MESSAGE_STATUS_TONE[s] ?? "neutral"}>{MESSAGE_STATUS_LABEL[s] ?? humanize(s)}</Badge>
                      </th>
                      {channels.map((c) => (
                        <td key={c} className="px-3 py-2 text-right">{count(c, s)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card
          title="Backups"
          actions={
            me.role === "owner" ? (
              <Button variant="secondary" loading={act.busy === "backup"} loadingText="Backing up…" onClick={() => void backup()}>
                Back up now
              </Button>
            ) : undefined
          }
        >
          {errAt("backup")}
          {data.lastBackup ? (
            <Notice tone="success" title={`Last backup ${timeAgo(data.lastBackup.at)}`}>
              <span className="break-all">
                {pkDate(data.lastBackup.at, true)} · {size(data.lastBackup.bytes)} · stored in {data.lastBackup.store}
              </span>
            </Notice>
          ) : (
            <Notice tone="warning" title="No backup yet">
              {me.role === "owner" ? "Tap Back up now to save a full copy of orders, products and settings." : "Ask the owner to make the first backup."}
            </Notice>
          )}
          {restored && (
            <Notice tone="success" title="Backup restored" className="mt-3">
              <span className="break-all">
                The shop now holds the data from {restored.from}. What was there just before is saved as {restored.safetyBackup}, so you can go back to it.
              </span>
            </Notice>
          )}
          {me.role !== "owner" && <p className="mt-2 text-sm text-ink-muted">Only the owner can start or restore a backup.</p>}
          {data.backups.length > 0 && (
            <ul className="mt-3 divide-y divide-line">
              {data.backups.map((b) => (
                <li key={b.name} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm">
                  <span className="min-w-0 flex-1 basis-48">
                    <span className="block break-all">{b.name}</span>
                    <span className="tnum block text-ink-muted">
                      {b.at ? `${pkDate(b.at, true)} · ` : ""}
                      {size(b.size)}
                    </span>
                  </span>
                  {me.role === "owner" && (
                    <Button variant="danger" onClick={() => askRestore(b.name)} aria-label={`Restore ${b.name}`}>
                      Restore
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {me.role === "owner" && data.backups.length > 0 && (
            <p className="mt-3 text-sm text-ink-muted">Restore replaces the shop&apos;s data with the copy you choose. It asks you to type RESTORE first, and it saves a backup of today&apos;s data before it starts.</p>
          )}
        </Card>

        <Card title="Send test emails">
          {errAt("emails")}
          <p className="mb-3 text-sm text-ink-muted">Sends one of every email, to customers and to you, so you can read them all in a real inbox.</p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void sendTestEmails();
            }}
          >
            <Input label="Send to" optional type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder={me.email} hint="Leave empty to use your own email." />
            <Button type="submit" variant="secondary" loading={act.busy === "emails"} loadingText="Sending…">
              Send test emails
            </Button>
          </form>
          {testEmails && (
            <div className="mt-4">
              <p className="text-sm font-semibold">
                {testEmails.sent} sent, {testEmails.failed} failed, to {testEmails.to} through {testEmails.provider}
              </p>
              <ul className="mt-2 divide-y divide-line">
                {testEmails.results.map((r, i) => (
                  <li key={`${r.template}-${i}`} className="flex items-start justify-between gap-3 py-1.5 text-sm">
                    <span className="min-w-0 break-words">
                      {humanize(r.template)}
                      {r.error && <span className="block text-error">{r.error}</span>}
                    </span>
                    <Badge tone={r.ok ? "success" : "error"}>{r.ok ? "Sent" : "Failed"}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        {me.role === "owner" && <AuditLog />}
      </div>

      <Dialog
        open={!!restoreName}
        onClose={() => {
          if (act.busy !== "restore") setRestoreName(null);
        }}
        title="Restore this backup?"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setRestoreName(null)} disabled={act.busy === "restore"}>
              Keep today&apos;s data
            </Button>
            <Button variant="danger" form="restore-form" type="submit" loading={act.busy === "restore"} loadingText="Restoring…" disabled={restoreWord !== "RESTORE"}>
              Replace data with this backup
            </Button>
          </div>
        }
      >
        <form
          id="restore-form"
          className="space-y-3 text-[15px]"
          onSubmit={(e) => {
            e.preventDefault();
            void doRestore();
          }}
        >
          <Notice tone="error" title="This replaces everything in the shop">
            Orders, customers, products, stock, pages and settings all go back to how they were in this backup. Anything added or changed since then is removed from the shop.
          </Notice>
          <p className="break-all">
            Backup: <span className="font-semibold">{restoreName}</span>
          </p>
          <p>A backup of the data as it is right now is saved first, so you can undo this by restoring that one.</p>
          <Input label="Type RESTORE to confirm" value={restoreWord} onChange={(e) => setRestoreWord(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} hint="Capital letters." />
          {inlineError?.where === "restore" && <Notice tone="error">{inlineError.message}</Notice>}
        </form>
      </Dialog>

      <Confirm open={!!dismiss} onClose={() => setDismiss(null)} onConfirm={() => void doDismiss()} title="Dismiss this failed job?" confirmLabel="Dismiss job" loading={act.busy === "dismiss"} error={inlineError?.where === "dismiss" ? inlineError.message : null}>
        <p>{dismiss ? humanize(dismiss.type) : ""} will be removed from this list and will not be tried again.</p>
      </Confirm>
    </>
  );
}

function AuditLog() {
  const { data, loading, error, reload } = useLoad<{ entries: AuditEntry[] }>("/admin/audit");
  const entries = data?.entries ?? [];
  return (
    <Card title="Audit log">
      <ListState loading={loading} error={error} onRetry={reload} hasData={!!data} isEmpty={entries.length === 0} empty={<Empty>Sign-ins, settings changes, exports and other sensitive actions will be recorded here.</Empty>}>
        <div className="max-h-[480px] overflow-y-auto">
          <ul className="divide-y divide-line">
            {entries.map((e) => (
              <li key={e._id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2 text-sm">
                <span className="min-w-0 break-words">
                  <span className="font-semibold">{e.actor}</span> · {humanize(e.action)}
                  {e.target && <span className="break-all text-ink-muted"> · {e.target}</span>}
                </span>
                <span className="tnum text-ink-muted">{pkDate(e.createdAt, true)}</span>
              </li>
            ))}
          </ul>
        </div>
      </ListState>
    </Card>
  );
}
