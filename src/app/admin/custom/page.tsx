"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import type { FormEvent } from "react";
import { Badge, Card, Chips, Empty, ListState, PageHeader, Pager, Toggle } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Input, Notice } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { call } from "@/lib/client";
import { dayToDate } from "@/lib/custom";
import { cx, formatPkMobile, pkDate, rs, timeAgo } from "@/lib/format";
import { CUSTOM_STATUS_LABEL, CUSTOM_STATUS_TONE, daysUntil, dueText } from "@/lib/admin/custom";
import type { CustomList, CustomRow, CustomSettings } from "@/lib/admin/custom";
import { qs, toInt, useAction, useLoad } from "@/lib/admin/hooks";

const VIEWS: { value: string; label: string; status?: string; count?: (c: CustomList["counts"]) => number }[] = [
  { value: "new", label: "To quote", status: "new", count: (c) => c.new ?? 0 },
  { value: "quoted", label: "Quoted", status: "quoted", count: (c) => c.quoted ?? 0 },
  { value: "accepted", label: "Waiting for payment", status: "accepted", count: (c) => c.accepted ?? 0 },
  { value: "board", label: "Making board", count: (c) => (c.paid ?? 0) + (c.making ?? 0) },
  { value: "ready", label: "Ready to pack", status: "ready", count: (c) => c.ready ?? 0 },
  { value: "dispatched", label: "Dispatched", status: "dispatched" },
  { value: "closed", label: "Declined or expired", status: "declined,expired" },
  { value: "all", label: "All" },
];

function CustomRequests() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const toast = useToast();
  const act = useAction();
  const status = params.get("status") ?? "";
  const board = params.get("view") === "board";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const view = board ? "board" : (VIEWS.find((v) => (v.status ?? "") === status && v.value !== "board")?.value ?? "all");

  const { data, error, loading, reload } = useLoad<CustomList>(`/admin/custom-requests${board ? "?board=1" : qs({ status, page })}`);
  const rows = data?.requests ?? [];

  async function move(r: CustomRow, action: "start-making" | "ready") {
    const ok = await act.run(`${action}:${r.id}`, () => call(`/admin/custom-requests/${r.id}/${action}`, { method: "POST" }));
    if (ok) toast(action === "ready" ? `${r.number} is ready to pack. The customer has been told.` : `Making ${r.number}`);
    reload();
  }

  return (
    <>
      <PageHeader title="Custom requests" sub="Requests from Design your own: quote them, make them, then pack them like any order." />

      <Chips
        label="Filter custom requests"
        value={view}
        options={VIEWS.map((v) => ({ value: v.value, label: v.label, count: data && v.count ? v.count(data.counts) : undefined }))}
        onChange={(v) => {
          const f = VIEWS.find((x) => x.value === v);
          router.push(`${pathname}${v === "board" ? "?view=board" : qs({ status: f?.status ?? null })}`);
        }}
      />

      {act.error && <Notice tone="error" className="mt-4">{act.error}</Notice>}

      <div className="mt-4">
        <ListState
          loading={loading}
          error={error}
          onRetry={reload}
          hasData={!!data}
          isEmpty={rows.length === 0}
          empty={
            <Empty>
              {board
                ? "Nothing to make right now. A custom set appears here as soon as you approve its payment."
                : view === "new"
                  ? "No requests waiting for a quote. New ones from Design your own appear here, and you get an alert."
                  : "No custom requests here yet."}
            </Empty>
          }
        >
          {board ? (
            <ul className="space-y-3">
              {rows.map((r) => {
                const late = r.dueAt ? daysUntil(r.dueAt) : 99;
                return (
                  <li key={r.id} className="rounded-lg border border-line bg-white p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link href={`/admin/custom/${r.id}`} className="tnum inline-flex min-h-11 items-center text-lg font-semibold text-raat underline underline-offset-2">
                          {r.number}
                        </Link>
                        <p className="text-[15px]">
                          {r.customer.name} · {r.customer.city}
                        </p>
                        {r.summary && <p className="text-sm text-ink-muted">{r.summary}</p>}
                      </div>
                      <div className="text-right">
                        <Badge tone={late < 0 ? "error" : late <= 1 ? "warning" : "neutral"}>{dueText(r.dueAt)}</Badge>
                        {r.dueAt && <p className="tnum mt-1 text-sm text-ink-muted">{pkDate(r.dueAt)}</p>}
                      </div>
                    </div>
                    <p className="mt-2 line-clamp-2 text-[15px] text-ink-muted">{r.description}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {r.status === "paid" ? (
                        <Button variant="night" loading={act.busy === `start-making:${r.id}`} disabled={act.busy !== null} onClick={() => void move(r, "start-making")}>
                          Start making
                        </Button>
                      ) : (
                        <Button loading={act.busy === `ready:${r.id}`} disabled={act.busy !== null} onClick={() => void move(r, "ready")}>
                          Ready to pack
                        </Button>
                      )}
                      <Badge tone={CUSTOM_STATUS_TONE[r.status]}>{CUSTOM_STATUS_LABEL[r.status]}</Badge>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link href={`/admin/custom/${r.id}`} className="flex min-h-16 items-start justify-between gap-3 px-4 py-3 hover:bg-chaandi/50">
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="tnum font-semibold">{r.number}</span>
                        <Badge tone={CUSTOM_STATUS_TONE[r.status]}>{CUSTOM_STATUS_LABEL[r.status]}</Badge>
                      </span>
                      <span className="block text-[15px]">
                        {r.customer.name} · {r.customer.city} · <span className="tnum">{formatPkMobile(r.customer.phone)}</span>
                      </span>
                      <span className="block truncate text-sm text-ink-muted">{[r.summary, r.description].filter(Boolean).join(" · ")}</span>
                      <span className="block text-sm text-ink-muted">
                        {timeAgo(r.createdAt)}
                        {r.imagesCount ? ` · ${r.imagesCount} image${r.imagesCount === 1 ? "" : "s"}` : ""}
                        {r.neededBy ? ` · needed by ${pkDate(dayToDate(r.neededBy))}` : ""}
                        {r.expiresAt ? ` · quote open until ${pkDate(r.expiresAt, true)}` : ""}
                      </span>
                    </span>
                    <span className={cx("tnum shrink-0 text-right text-[15px] font-semibold", r.price === null && "text-ink-muted")}>{r.price === null ? "No price yet" : rs(r.price)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {!board && data && <Pager page={data.page} pages={data.pages} onPage={(p) => router.push(`${pathname}${qs({ status, page: p })}`)} />}
        </ListState>
      </div>

      <SettingsCard />
    </>
  );
}

/** The few settings custom orders need, kept beside the queue. */
function SettingsCard() {
  const toast = useToast();
  const act = useAction();
  const { data, error, reload } = useLoad<{ settings: CustomSettings }>("/admin/custom-requests/settings");
  const [form, setForm] = useState<{ enabled: boolean; minMakingDays: string; quoteExpiryDays: string; sizes: string } | null>(null);
  const [local, setLocal] = useState<Record<string, string>>({});
  const s = data?.settings;
  const f = form ?? (s ? { enabled: s.enabled, minMakingDays: String(s.minMakingDays), quoteExpiryDays: String(s.quoteExpiryDays), sizes: s.standardSizes.join(", ") } : null);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!f) return;
    const errs: Record<string, string> = {};
    const min = toInt(f.minMakingDays);
    const exp = toInt(f.quoteExpiryDays);
    const sizes = f.sizes.split(",").map((x) => x.trim()).filter(Boolean);
    if (min === null || min < 0 || min > 120) errs.minMakingDays = "Enter a whole number of days, 0 to 120.";
    if (exp === null || exp < 1 || exp > 30) errs.quoteExpiryDays = "Enter a whole number of days, 1 to 30.";
    if (!sizes.length) errs.standardSizes = "Add at least one size, like XS, S, M, L.";
    setLocal(errs);
    if (Object.keys(errs).length) return;
    const r = await act.run("save", () => call<{ settings: CustomSettings }>("/admin/custom-requests/settings", { method: "PUT", body: { enabled: f.enabled, minMakingDays: min, quoteExpiryDays: exp, standardSizes: sizes } }));
    if (r) {
      toast("Custom order settings saved");
      setForm(null);
      reload();
    }
  }

  return (
    <Card title="Custom order settings" className="mt-8">
      {error && !s ? (
        <Notice tone="error">{error}</Notice>
      ) : !f ? (
        <p className="text-ink-muted">Loading…</p>
      ) : (
        <form onSubmit={save} noValidate className="space-y-4">
          <Toggle label="Take custom requests" hint="When off, the Design your own page says custom orders are paused." checked={f.enabled} onChange={(v) => setForm({ ...f, enabled: v })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Fewest days to make a set" inputMode="numeric" value={f.minMakingDays} onChange={(e) => setForm({ ...f, minMakingDays: e.target.value })} error={local.minMakingDays ?? act.fields.minMakingDays} hint="Customers can't ask for a date sooner than this many days from today." />
            <Input label="Days a quote stays open" inputMode="numeric" value={f.quoteExpiryDays} onChange={(e) => setForm({ ...f, quoteExpiryDays: e.target.value })} error={local.quoteExpiryDays ?? act.fields.quoteExpiryDays} hint="You can change it on each quote." />
          </div>
          <Input label="Standard sizes customers can choose" value={f.sizes} onChange={(e) => setForm({ ...f, sizes: e.target.value })} error={local.standardSizes ?? act.fields.standardSizes} hint="Separate with commas. They can always send ten measurements instead." />
          {act.error && <Notice tone="error">{act.error}</Notice>}
          <Button type="submit" variant="night" loading={act.busy === "save"}>
            Save settings
          </Button>
        </form>
      )}
    </Card>
  );
}

export default function Page() {
  return (
    <Suspense>
      <CustomRequests />
    </Suspense>
  );
}
