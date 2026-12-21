"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice, Select, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Badge, Card, Confirm, Empty, Toggle } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { formatPkMobile, rs } from "@/lib/format";
import { useAction } from "@/lib/admin/hooks";
import { ALERT_LABEL, humanize } from "@/lib/admin/labels";
import type { PaymentAccount, Settings } from "@/lib/admin/types";

export interface SectionProps {
  settings: Settings;
  onSaved: (s: Settings) => void;
}

/** Save one section: PUT /admin/settings with only that section's keys. */
function useSettingsSave(onSaved: (s: Settings) => void) {
  const toast = useToast();
  const act = useAction();
  async function save(body: Record<string, unknown>, done = "Settings saved") {
    const r = await act.run("save", () => call<{ settings: Settings }>("/admin/settings", { method: "PUT", body }));
    if (r) {
      onSaved(r.settings);
      toast(done);
      return true;
    }
    return false;
  }
  return { save, saving: act.busy === "save", fields: act.fields, error: act.error };
}

function SaveBar({ saving, error, hasFieldErrors, label = "Save changes" }: { saving: boolean; error: string | null; hasFieldErrors?: boolean; label?: string }) {
  return (
    <div className="mt-5 space-y-3">
      {(error || hasFieldErrors) && <Notice tone="error">{hasFieldErrors ? "Please check the highlighted fields." : error}</Notice>}
      <Button type="submit" loading={saving} loadingText="Saving…">
        {label}
      </Button>
    </div>
  );
}

/** Text → number for the API. Returns null when it isn't a number in range. */
function num(s: string, opts: { int?: boolean; min?: number; max?: number } = {}): number | null {
  const t = s.replace(/[,\s]/g, "");
  if (t === "" || !/^-?\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  if (opts.int !== false && !Number.isInteger(n)) return null;
  if (opts.min !== undefined && n < opts.min) return null;
  if (opts.max !== undefined && n > opts.max) return null;
  return n;
}

function Mode({ label, value }: { label: string; value: string | boolean | undefined }) {
  const v = String(value ?? "");
  const mock = v.toLowerCase().startsWith("mock") || v === "" || v === "false" || v === "none" || v === "manual";
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-[15px]">
      <span className="text-ink-muted">{label}</span>
      <Badge tone={mock ? "warning" : "success"}>{v === "true" ? "Connected" : v === "false" ? "Not connected" : v || "Off"}</Badge>
    </div>
  );
}

/* ----------------------------- Business ----------------------------- */

export function BusinessSection({ settings, onSaved }: SectionProps) {
  const [b, setB] = useState({ ...settings.business, whatsapp: settings.business.whatsapp ? formatPkMobile(settings.business.whatsapp) : "" });
  const { save, saving, fields, error } = useSettingsSave(onSaved);
  const set = (k: keyof Settings["business"]) => (e: { target: { value: string } }) => setB((s) => ({ ...s, [k]: e.target.value }));
  return (
    <Card title="Business details">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save({ business: b });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Shop name" value={b.name} maxLength={80} onChange={set("name")} error={fields["business.name"]} />
          <Input label="Legal name" optional value={b.legalName} maxLength={120} onChange={set("legalName")} error={fields["business.legalName"]} />
          <Input label="Phone" optional type="tel" value={b.phone} maxLength={30} onChange={set("phone")} error={fields["business.phone"]} />
          <Input label="WhatsApp number" optional type="tel" value={b.whatsapp} maxLength={30} onChange={set("whatsapp")} hint="A Pakistani mobile like 0300 1234567. Customers message this number." error={fields["business.whatsapp"] ?? (error?.startsWith("WhatsApp") ? error : null)} />
          <Input label="Email" type="email" value={b.email} maxLength={120} onChange={set("email")} error={fields["business.email"]} />
          <Input label="Instagram link" optional value={b.instagram} maxLength={200} onChange={set("instagram")} placeholder="https://instagram.com/…" error={fields["business.instagram"]} />
          <Input label="Facebook link" optional value={b.facebook} maxLength={200} onChange={set("facebook")} placeholder="https://facebook.com/…" error={fields["business.facebook"]} />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Textarea label="Address" optional rows={3} value={b.address} maxLength={300} onChange={set("address")} error={fields["business.address"]} />
          <Textarea label="Return address" optional rows={3} value={b.returnAddress} maxLength={300} onChange={set("returnAddress")} hint="Printed on the address label as the sender." error={fields["business.returnAddress"]} />
        </div>
        <SaveBar saving={saving} error={error} hasFieldErrors={Object.keys(fields).length > 0} />
      </form>
    </Card>
  );
}

/* ----------------------------- Delivery ----------------------------- */

export function DeliverySection({ settings, onSaved }: SectionProps) {
  const d = settings.delivery;
  const [f, setF] = useState({
    defaultFee: String(d.defaultFee),
    freeDeliveryThreshold: String(d.freeDeliveryThreshold),
    defaultEtaMinDays: String(d.defaultEtaMinDays),
    defaultEtaMaxDays: String(d.defaultEtaMaxDays),
    courierCostPerParcel: String(d.courierCostPerParcel),
    returnCostPerParcel: String(d.returnCostPerParcel),
  });
  const [local, setLocal] = useState<Record<string, string>>({});
  const { save, saving, fields, error } = useSettingsSave(onSaved);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const err = (k: keyof typeof f) => local[k] ?? fields[`delivery.${k}`];

  function submit() {
    const limits: Record<keyof typeof f, [number, string]> = {
      defaultFee: [5000, "Enter whole rupees, 0 to 5,000."],
      freeDeliveryThreshold: [1_000_000, "Enter whole rupees. Use 0 for no free delivery."],
      defaultEtaMinDays: [30, "Enter days, 0 to 30."],
      defaultEtaMaxDays: [60, "Enter days, 0 to 60."],
      courierCostPerParcel: [5000, "Enter whole rupees, 0 to 5,000."],
      returnCostPerParcel: [5000, "Enter whole rupees, 0 to 5,000."],
    };
    const errs: Record<string, string> = {};
    const out: Record<string, number> = {};
    for (const k of Object.keys(limits) as (keyof typeof f)[]) {
      const n = num(f[k], { min: 0, max: limits[k][0] });
      if (n === null) errs[k] = limits[k][1];
      else out[k] = n;
    }
    if (!errs.defaultEtaMinDays && !errs.defaultEtaMaxDays && (out.defaultEtaMinDays ?? 0) > (out.defaultEtaMaxDays ?? 0)) errs.defaultEtaMaxDays = "Must be the same as or more than the shortest.";
    setLocal(errs);
    if (Object.keys(errs).length) return;
    void save({ delivery: out });
  }

  return (
    <Card title="Delivery fees">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Default delivery fee (Rs)" inputMode="numeric" value={f.defaultFee} onChange={set("defaultFee")} hint="Used when a city has no fee of its own." error={err("defaultFee")} />
          <Input label="Free delivery from (Rs)" inputMode="numeric" value={f.freeDeliveryThreshold} onChange={set("freeDeliveryThreshold")} hint="Orders of this much or more are delivered free. Use 0 to turn it off." error={err("freeDeliveryThreshold")} />
          <Input label="Shortest delivery time (days)" inputMode="numeric" value={f.defaultEtaMinDays} onChange={set("defaultEtaMinDays")} error={err("defaultEtaMinDays")} />
          <Input label="Longest delivery time (days)" inputMode="numeric" value={f.defaultEtaMaxDays} onChange={set("defaultEtaMaxDays")} error={err("defaultEtaMaxDays")} />
          <Input label="What the courier charges you per parcel (Rs)" inputMode="numeric" value={f.courierCostPerParcel} onChange={set("courierCostPerParcel")} hint="Only for your profit report. Customers never see it." error={err("courierCostPerParcel")} />
          <Input label="Extra cost of a returned parcel (Rs)" inputMode="numeric" value={f.returnCostPerParcel} onChange={set("returnCostPerParcel")} hint="Only for your profit report." error={err("returnCostPerParcel")} />
        </div>
        <SaveBar saving={saving} error={error} hasFieldErrors={Object.keys(fields).length > 0 || Object.keys(local).length > 0} />
      </form>
    </Card>
  );
}

/* ----------------------------- Payments ----------------------------- */

const METHODS: { value: PaymentAccount["method"]; label: string }[] = [
  { value: "bank", label: "Bank transfer" },
  { value: "easypaisa", label: "Easypaisa" },
  { value: "jazzcash", label: "JazzCash" },
];

const blankAccount: PaymentAccount = { method: "bank", title: "", accountName: "", accountNumber: "", iban: "", instructions: "", enabled: true };

function cleanAccount(a: PaymentAccount): PaymentAccount {
  return { method: a.method, title: a.title.trim(), accountName: a.accountName ?? "", accountNumber: a.accountNumber ?? "", iban: a.iban ?? "", instructions: a.instructions ?? "", enabled: a.enabled !== false };
}

export function PaymentsSection({ settings, onSaved, integrations }: SectionProps & { integrations: Record<string, string | boolean> }) {
  const p = settings.payments;
  const [codEnabled, setCodEnabled] = useState(p.codEnabled);
  const [codMaxOrder, setCodMaxOrder] = useState(String(p.codMaxOrder));
  const [advance, setAdvance] = useState(String(p.advanceDiscountPercent));
  const [accounts, setAccounts] = useState<PaymentAccount[]>(() => p.accounts.map(cleanAccount));
  const [local, setLocal] = useState<Record<string, string>>({});
  const [edit, setEdit] = useState<{ index: number; value: PaymentAccount } | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [removeIndex, setRemoveIndex] = useState<number | null>(null);
  const { save, saving, fields, error } = useSettingsSave(onSaved);

  function submit() {
    const errs: Record<string, string> = {};
    const max = num(codMaxOrder, { min: 0 });
    const adv = num(advance, { int: false, min: 0, max: 50 });
    if (max === null) errs.codMaxOrder = "Enter whole rupees.";
    if (adv === null) errs.advance = "Enter a percentage from 0 to 50.";
    setLocal(errs);
    if (Object.keys(errs).length) return;
    void save({ payments: { codEnabled, codMaxOrder: max, advanceDiscountPercent: adv, accounts } });
  }

  function applyEdit() {
    if (!edit) return;
    if (!edit.value.title.trim()) return setEditError("Give the account a name customers will recognise.");
    if (!edit.value.accountNumber.trim() && !edit.value.iban.trim()) return setEditError("Enter the account number or the IBAN.");
    const v = cleanAccount(edit.value);
    setAccounts((list) => (edit.index >= list.length ? [...list, v] : list.map((a, i) => (i === edit.index ? v : a))));
    setEdit(null);
  }

  const acctFieldError = Object.keys(fields).find((k) => k.startsWith("payments.accounts"));
  const dirtyAccounts = JSON.stringify(accounts) !== JSON.stringify(p.accounts.map(cleanAccount));

  return (
    <Card title="Payments">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Toggle label="Cash on delivery" hint="Turn off to accept advance payment only." checked={codEnabled} onChange={setCodEnabled} />
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Input label="Largest cash on delivery order (Rs)" inputMode="numeric" value={codMaxOrder} onChange={(e) => setCodMaxOrder(e.target.value)} hint="Bigger orders must be paid in advance." error={local.codMaxOrder ?? fields["payments.codMaxOrder"]} />
          <Input label="Discount for paying in advance (%)" inputMode="decimal" value={advance} onChange={(e) => setAdvance(e.target.value)} hint="Use 0 for no discount." error={local.advance ?? fields["payments.advanceDiscountPercent"]} />
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg">Payment accounts</h3>
          <Button variant="secondary" disabled={accounts.length >= 10} onClick={() => { setEditError(null); setEdit({ index: accounts.length, value: { ...blankAccount } }); }}>
            Add account
          </Button>
        </div>
        <p className="mb-3 mt-1 text-sm text-ink-muted">Customers who pay in advance see these at checkout and in their order email.</p>
        {accounts.length === 0 ? (
          <Empty>Your bank, Easypaisa and JazzCash accounts will appear here. Add one so customers can pay in advance.</Empty>
        ) : (
          <ul className="divide-y divide-line rounded-md border border-line">
            {accounts.map((a, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    <span className="break-words">{a.title}</span>
                    <Badge>{METHODS.find((m) => m.value === a.method)?.label ?? a.method}</Badge>
                    {!a.enabled && <Badge tone="warning">Hidden</Badge>}
                  </p>
                  <p className="tnum break-all text-sm text-ink-muted">{[a.accountName, a.accountNumber, a.iban].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" className="min-h-11" onClick={() => { setEditError(null); setEdit({ index: i, value: { ...a } }); }}>
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" className="min-h-11 text-error" onClick={() => setRemoveIndex(i)}>
                    Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {dirtyAccounts && <p className="mt-2 text-sm text-warning">Account changes are not saved yet. Tap Save changes.</p>}
        {acctFieldError && <p role="alert" className="mt-2 text-sm text-error">{fields[acctFieldError]}</p>}

        <SaveBar saving={saving} error={error} hasFieldErrors={Object.keys(fields).length > 0 || Object.keys(local).length > 0} />
      </form>

      <div className="mt-6 border-t border-line pt-4">
        <Mode label="Image and screenshot storage" value={integrations.storage} />
      </div>

      <Dialog
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit && edit.index < accounts.length ? "Edit account" : "Add account"}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button variant="night" onClick={applyEdit}>
              Done
            </Button>
          </div>
        }
      >
        {edit && (
          <div className="space-y-4">
            <Select label="Type" value={edit.value.method} onChange={(e) => setEdit({ ...edit, value: { ...edit.value, method: e.target.value as PaymentAccount["method"] } })}>
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
            <Input label="Name shown to customers" value={edit.value.title} maxLength={60} onChange={(e) => setEdit({ ...edit, value: { ...edit.value, title: e.target.value } })} placeholder="e.g. Meezan Bank" />
            <Input label="Account holder" optional value={edit.value.accountName} maxLength={80} onChange={(e) => setEdit({ ...edit, value: { ...edit.value, accountName: e.target.value } })} />
            <Input label="Account or mobile number" value={edit.value.accountNumber} maxLength={40} onChange={(e) => setEdit({ ...edit, value: { ...edit.value, accountNumber: e.target.value } })} />
            <Input label="IBAN" optional value={edit.value.iban} maxLength={40} onChange={(e) => setEdit({ ...edit, value: { ...edit.value, iban: e.target.value } })} />
            <Textarea label="Instructions" optional rows={2} value={edit.value.instructions} maxLength={300} onChange={(e) => setEdit({ ...edit, value: { ...edit.value, instructions: e.target.value } })} placeholder="e.g. Send the exact amount and upload the screenshot." />
            <Toggle label="Show to customers" checked={edit.value.enabled} onChange={(v) => setEdit({ ...edit, value: { ...edit.value, enabled: v } })} />
            {editError && <Notice tone="error">{editError}</Notice>}
          </div>
        )}
      </Dialog>

      <Confirm
        open={removeIndex !== null}
        onClose={() => setRemoveIndex(null)}
        onConfirm={() => {
          setAccounts((list) => list.filter((_, i) => i !== removeIndex));
          setRemoveIndex(null);
        }}
        title="Remove this account?"
        confirmLabel="Remove account"
      >
        <p>{removeIndex !== null ? accounts[removeIndex]?.title : ""} will be taken off the list. It is removed from checkout when you tap Save changes.</p>
      </Confirm>
    </Card>
  );
}

/* ----------------------------- Messages ----------------------------- */

function hourLabel(h: number) {
  if (h === 24) return "Midnight";
  return `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
}

export function MessagesSection({ settings, onSaved, integrations }: SectionProps & { integrations: Record<string, string | boolean> }) {
  const m = settings.messaging;
  const [f, setF] = useState({
    reminder1Hours: String(m.reminder1Hours),
    reminder2Hours: String(m.reminder2Hours),
    autoCancelHours: String(m.autoCancelHours),
    reviewRequestDays: String(m.reviewRequestDays),
  });
  const [quietStart, setQuietStart] = useState(m.quietStartHour);
  const [quietEnd, setQuietEnd] = useState(m.quietEndHour);
  const [summaryHour, setSummaryHour] = useState(m.dailySummaryHour);
  const [local, setLocal] = useState<Record<string, string>>({});
  const { save, saving, fields, error } = useSettingsSave(onSaved);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const err = (k: string) => local[k] ?? fields[`messaging.${k}`];

  function submit() {
    const errs: Record<string, string> = {};
    const r1 = num(f.reminder1Hours, { int: false, min: 0.01, max: 72 });
    const r2 = num(f.reminder2Hours, { int: false, min: 0.02, max: 96 });
    const ac = num(f.autoCancelHours, { int: false, min: 0.03, max: 240 });
    const rv = num(f.reviewRequestDays, { int: false, min: 0, max: 60 });
    if (r1 === null) errs.reminder1Hours = "Enter hours, up to 72.";
    if (r2 === null) errs.reminder2Hours = "Enter hours, up to 96.";
    else if (r1 !== null && r2 <= r1) errs.reminder2Hours = "Must be later than the first reminder.";
    if (ac === null) errs.autoCancelHours = "Enter hours, up to 240.";
    else if (r2 !== null && ac <= r2) errs.autoCancelHours = "Must be later than the second reminder.";
    if (rv === null) errs.reviewRequestDays = "Enter days, 0 to 60.";
    if (quietEnd <= quietStart) errs.quietEndHour = "Must be later than the start.";
    setLocal(errs);
    if (Object.keys(errs).length) return;
    void save({ messaging: { reminder1Hours: r1, reminder2Hours: r2, autoCancelHours: ac, reviewRequestDays: rv, quietStartHour: quietStart, quietEndHour: quietEnd, dailySummaryHour: summaryHour } });
  }

  return (
    <Card title="Message timing">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <p className="mb-4 text-sm text-ink-muted">When a customer hasn&apos;t confirmed their order, we remind them twice, then add them to your call list, then cancel.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First reminder after (hours)" inputMode="decimal" value={f.reminder1Hours} onChange={set("reminder1Hours")} error={err("reminder1Hours")} />
          <Input label="Second reminder after (hours)" inputMode="decimal" value={f.reminder2Hours} onChange={set("reminder2Hours")} error={err("reminder2Hours")} />
          <Input label="Cancel if still no answer after (hours)" inputMode="decimal" value={f.autoCancelHours} onChange={set("autoCancelHours")} error={err("autoCancelHours")} />
          <Input label="Ask for a review after delivery (days)" inputMode="decimal" value={f.reviewRequestDays} onChange={set("reviewRequestDays")} error={err("reviewRequestDays")} />
          <Select label="Send messages from" value={quietStart} onChange={(e) => setQuietStart(Number(e.target.value))} hint="Pakistan time. Reminders wait for this window." error={err("quietStartHour")}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {hourLabel(h)}
              </option>
            ))}
          </Select>
          <Select label="Until" value={quietEnd} onChange={(e) => setQuietEnd(Number(e.target.value))} error={err("quietEndHour")}>
            {Array.from({ length: 24 }, (_, i) => i + 1).map((h) => (
              <option key={h} value={h}>
                {hourLabel(h)}
              </option>
            ))}
          </Select>
          <Select label="Daily summary arrives at" value={summaryHour} onChange={(e) => setSummaryHour(Number(e.target.value))} hint="Pakistan time." error={err("dailySummaryHour")}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {hourLabel(h)}
              </option>
            ))}
          </Select>
        </div>
        <SaveBar saving={saving} error={error} hasFieldErrors={Object.keys(fields).length > 0 || Object.keys(local).length > 0} />
      </form>

      <div className="mt-6 border-t border-line pt-4">
        <h3 className="mb-1 text-lg">How messages are sent</h3>
        <Mode label="Email" value={integrations.email} />
        <Mode label="WhatsApp" value={integrations.whatsapp} />
        <Mode label="WhatsApp connected" value={integrations.whatsappConnected} />
        {integrations.emailFrom && (
          <div className="flex items-baseline justify-between gap-3 py-1.5 text-[15px]">
            <span className="shrink-0 text-ink-muted">Emails come from</span>
            <span className="min-w-0 break-all text-right">{String(integrations.emailFrom)}</span>
          </div>
        )}
        {integrations.replyTo && (
          <div className="flex items-baseline justify-between gap-3 py-1.5 text-[15px]">
            <span className="shrink-0 text-ink-muted">Replies go to</span>
            <span className="min-w-0 break-all text-right">{String(integrations.replyTo)}</span>
          </div>
        )}
        <p className="mt-2 text-sm text-ink-muted">When WhatsApp isn&apos;t connected, each message waits on the order page with a Send on WhatsApp button for you to tap.</p>
      </div>
    </Card>
  );
}

/* ----------------------------- Alerts ----------------------------- */

function ListEditor({ label, hint, items, onChange, placeholder, validate, inputMode, max }: { label: string; hint: ReactNode; items: string[]; onChange: (v: string[]) => void; placeholder: string; validate: (v: string) => string | null; inputMode?: "email" | "numeric" | "text"; max: number }) {
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  function add() {
    const v = text.trim();
    const problem = !v ? "Type it first." : items.includes(v) ? "That is already on the list." : items.length >= max ? `You can have up to ${max}.` : validate(v);
    if (problem) return setErr(problem);
    onChange([...items, v]);
    setText("");
    setErr(null);
  }
  return (
    <div>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Input
            label={label}
            value={text}
            inputMode={inputMode}
            placeholder={placeholder}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
          />
        </div>
        <Button variant="secondary" className="min-h-12" onClick={add}>
          Add
        </Button>
      </div>
      {err ? <p role="alert" className="mt-1.5 text-sm text-error">{err}</p> : <p className="mt-1.5 text-sm text-ink-muted">{hint}</p>}
      {items.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {items.map((it) => (
            <li key={it} className="flex max-w-full items-center rounded-full border border-line bg-chaandi pl-3.5 text-sm">
              <span className="tnum min-w-0 break-all py-1">{it}</span>
              <button type="button" aria-label={`Remove ${it}`} onClick={() => onChange(items.filter((x) => x !== it))} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-raat/5">
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AlertsSection({ settings, onSaved, alertKinds, integrations }: SectionProps & { alertKinds: string[]; integrations: Record<string, string | boolean> }) {
  const a = settings.alerts;
  const [emails, setEmails] = useState<string[]>(a.emails ?? []);
  const [chats, setChats] = useState<string[]>(a.telegramChatIds ?? []);
  // Alerts are on unless switched off.
  const [enabled, setEnabled] = useState<Record<string, boolean>>(() => Object.fromEntries(alertKinds.map((k) => [k, a.enabled?.[k] !== false])));
  const { save, saving, fields, error } = useSettingsSave(onSaved);
  const firstField = Object.keys(fields)[0];

  return (
    <Card title="Alerts">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save({ alerts: { emails, telegramChatIds: chats, enabled } });
        }}
      >
        <div className="space-y-5">
          <ListEditor label="Email alerts to" hint="Add each address that should hear about new orders and problems." items={emails} onChange={setEmails} placeholder="you@example.com" inputMode="email" max={10} validate={(v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? null : "That doesn't look like an email address.")} />
          <ListEditor label="Telegram chat IDs" hint="A chat ID is a number. Message your alerts bot, then add the ID it gives you." items={chats} onChange={setChats} placeholder="123456789" inputMode="text" max={10} validate={(v) => (/^-?\d{3,20}$/.test(v) ? null : "Chat IDs are numbers.")} />
        </div>

        <h3 className="mb-1 mt-6 text-lg">Tell me about</h3>
        <div className="divide-y divide-line">
          {alertKinds.map((k) => (
            <Toggle key={k} label={ALERT_LABEL[k] ?? humanize(k)} checked={enabled[k] !== false} onChange={(v) => setEnabled((s) => ({ ...s, [k]: v }))} />
          ))}
        </div>
        {firstField && <p role="alert" className="mt-2 text-sm text-error">{fields[firstField]}</p>}
        <SaveBar saving={saving} error={error} />
      </form>
      <div className="mt-6 border-t border-line pt-4">
        <Mode label="Telegram" value={integrations.telegram} />
        <Mode label="Email" value={integrations.email} />
        <p className="mt-2 text-sm text-ink-muted">Send yourself a test from System health.</p>
      </div>
    </Card>
  );
}

/* ----------------------------- Shop ----------------------------- */

export function ShopSection({ settings, onSaved, integrations }: SectionProps & { integrations: Record<string, string | boolean> }) {
  const [pixel, setPixel] = useState(settings.tracking?.metaPixelId ?? "");
  const [low, setLow] = useState(String(settings.stock?.defaultLowStockLevel ?? 2));
  const [windowDays, setWindowDays] = useState(String(settings.exchange?.windowDays ?? 7));
  const [maintenance, setMaintenance] = useState(settings.maintenanceMode);
  const [message, setMessage] = useState(settings.maintenanceMessage ?? "");
  const [local, setLocal] = useState<Record<string, string>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { save, saving, fields, error } = useSettingsSave(onSaved);

  function build(): Record<string, unknown> | null {
    const errs: Record<string, string> = {};
    const lowN = num(low, { min: 0, max: 1000 });
    const winN = num(windowDays, { min: 0, max: 60 });
    if (!/^\d{0,20}$/.test(pixel.trim())) errs.pixel = "The pixel ID is a number.";
    if (lowN === null) errs.low = "Enter a whole number, 0 to 1,000.";
    if (winN === null) errs.windowDays = "Enter days, 0 to 60.";
    setLocal(errs);
    if (Object.keys(errs).length) return null;
    return { tracking: { metaPixelId: pixel.trim() }, stock: { defaultLowStockLevel: lowN }, exchange: { windowDays: winN }, maintenanceMode: maintenance, maintenanceMessage: message };
  }

  function submit() {
    const body = build();
    if (!body) return;
    if (maintenance && !settings.maintenanceMode) return setConfirmOpen(true);
    void save(body);
  }

  async function confirmMaintenance() {
    const body = build();
    if (!body) return setConfirmOpen(false);
    await save(body, "The shop is now closed for maintenance");
    setConfirmOpen(false);
  }

  return (
    <Card title="Shop">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Meta pixel ID" optional inputMode="numeric" value={pixel} maxLength={20} onChange={(e) => setPixel(e.target.value)} hint="Numbers only. Leave empty to turn the pixel off." error={local.pixel ?? fields["tracking.metaPixelId"]} />
          <Input label="Low stock level for new pieces" inputMode="numeric" value={low} onChange={(e) => setLow(e.target.value)} hint="You are alerted when a piece has this many or fewer left." error={local.low ?? fields["stock.defaultLowStockLevel"]} />
          <Input label="Exchange window (days)" inputMode="numeric" value={windowDays} onChange={(e) => setWindowDays(e.target.value)} hint="How long after delivery a customer can ask for an exchange. Use 0 for none." error={local.windowDays ?? fields["exchange.windowDays"]} />
        </div>

        <div className="mt-6 rounded-md border border-line p-4">
          <Toggle label="Maintenance mode" hint="Closes the shop to customers and shows your message. The admin keeps working." checked={maintenance} onChange={setMaintenance} />
          <div className="mt-3">
            <Textarea label="Message customers see" rows={2} maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} error={fields.maintenanceMessage} />
          </div>
          {settings.maintenanceMode && <Notice tone="warning" className="mt-3" title="The shop is closed right now">Turn maintenance mode off and save to open it again.</Notice>}
        </div>

        <SaveBar saving={saving && !confirmOpen} error={confirmOpen ? null : error} hasFieldErrors={Object.keys(fields).length > 0 || Object.keys(local).length > 0} />
      </form>

      <div className="mt-6 border-t border-line pt-4">
        <Mode label="Meta Conversions API" value={integrations.metaCapi} />
        <Mode label="Courier" value={integrations.courier} />
        <Mode label="Backups" value={integrations.backup} />
      </div>

      <Confirm open={confirmOpen} onClose={() => setConfirmOpen(false)} onConfirm={() => void confirmMaintenance()} title="Close the shop for maintenance?" confirmLabel="Close the shop" loading={saving} error={error}>
        <p>Customers will not be able to browse or order until you turn this off. They will see: “{message || "We're polishing a few things. Back very soon."}”</p>
      </Confirm>
    </Card>
  );
}

/** Free delivery line used on the Delivery tab summary. */
export function deliverySummary(s: Settings) {
  return s.delivery.freeDeliveryThreshold > 0 ? `Free delivery from ${rs(s.delivery.freeDeliveryThreshold)}` : "No free delivery level";
}
