"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice, Select } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Badge, Confirm, Empty, ListState, PageHeader, Toggle } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { pkDate, rs } from "@/lib/format";
import { isoToPkLocal, pkLocalToIso, toInt, useAction, useLoad } from "@/lib/admin/hooks";

type CouponType = "percent" | "fixed" | "free_delivery";

interface Coupon {
  id: string;
  code: string;
  type: CouponType;
  value: number;
  minSpend: number;
  maxDiscount: number | null;
  startsAt: string | null;
  endsAt: string | null;
  totalLimit: number | null;
  perPhoneLimit: number | null;
  usedCount: number;
  active: boolean;
  note: string;
}

interface Draft {
  id: string | null;
  code: string;
  type: CouponType;
  value: string;
  minSpend: string;
  maxDiscount: string;
  startsAt: string;
  endsAt: string;
  totalLimit: string;
  perPhoneLimit: string;
  active: boolean;
  note: string;
}

const str = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

function describe(c: Coupon) {
  if (c.type === "percent") return `${c.value}% off${c.maxDiscount ? `, up to ${rs(c.maxDiscount)}` : ""}`;
  if (c.type === "fixed") return `${rs(c.value)} off`;
  return "Free delivery";
}

function state(c: Coupon, now: number): { label: string; tone: "success" | "warning" | "neutral" | "error" } {
  if (!c.active) return { label: "Off", tone: "neutral" };
  if (c.endsAt && new Date(c.endsAt).getTime() < now) return { label: "Ended", tone: "error" };
  if (c.startsAt && new Date(c.startsAt).getTime() > now) return { label: "Not started", tone: "warning" };
  if (c.totalLimit !== null && c.usedCount >= c.totalLimit) return { label: "Used up", tone: "error" };
  return { label: "Active", tone: "success" };
}

export default function CouponsPage() {
  const toast = useToast();
  const { data, loading, error, reload } = useLoad<{ coupons: Coupon[] }>("/admin/coupons");
  const [draft, setDraft] = useState<Draft | null>(null);
  // Fixed when the page opens, so rendering stays pure.
  const [now] = useState(() => Date.now());
  const coupons = data?.coupons ?? [];
  const blank: Draft = { id: null, code: "", type: "percent", value: "10", minSpend: "0", maxDiscount: "", startsAt: "", endsAt: "", totalLimit: "", perPhoneLimit: "1", active: true, note: "" };

  function edit(c: Coupon) {
    setDraft({
      id: c.id,
      code: c.code,
      type: c.type,
      value: String(c.value ?? 0),
      minSpend: String(c.minSpend ?? 0),
      maxDiscount: str(c.maxDiscount),
      startsAt: isoToPkLocal(c.startsAt),
      endsAt: isoToPkLocal(c.endsAt),
      totalLimit: str(c.totalLimit),
      perPhoneLimit: str(c.perPhoneLimit),
      active: c.active,
      note: c.note ?? "",
    });
  }

  return (
    <>
      <PageHeader title="Coupons" sub="Discount codes customers type at checkout." actions={<Button onClick={() => setDraft(blank)}>New coupon</Button>} />
      <ListState
        loading={loading}
        error={error}
        onRetry={reload}
        hasData={!!data}
        isEmpty={coupons.length === 0}
        empty={<Empty action={<Button onClick={() => setDraft(blank)}>New coupon</Button>}>Your discount codes will appear here with how often each was used. Create the first one.</Empty>}
      >
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
          {coupons.map((c) => {
            const st = state(c, now);
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="break-all font-semibold tracking-wide">{c.code}</span>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </p>
                  <p className="tnum text-[15px]">
                    {describe(c)}
                    {c.minSpend > 0 && ` on orders of ${rs(c.minSpend)} or more`}
                  </p>
                  <p className="tnum text-sm text-ink-muted">
                    Used {c.usedCount}
                    {c.totalLimit !== null ? ` of ${c.totalLimit}` : " times"}
                    {c.perPhoneLimit !== null && ` · ${c.perPhoneLimit} per phone number`}
                    {c.startsAt && ` · from ${pkDate(c.startsAt, true)}`}
                    {c.endsAt && ` · until ${pkDate(c.endsAt, true)}`}
                  </p>
                  {c.note && <p className="text-sm text-ink-muted">{c.note}</p>}
                </div>
                <Button variant="secondary" onClick={() => edit(c)} aria-label={`Edit ${c.code}`}>
                  Edit
                </Button>
              </li>
            );
          })}
        </ul>
      </ListState>

      {draft && (
        <CouponForm
          key={draft.id ?? "new"}
          initial={draft}
          onClose={() => setDraft(null)}
          onDone={(msg) => {
            setDraft(null);
            toast(msg);
            reload();
          }}
        />
      )}
    </>
  );
}

function CouponForm({ initial, onClose, onDone }: { initial: Draft; onClose: () => void; onDone: (message: string) => void }) {
  const act = useAction();
  const [d, setD] = useState(initial);
  const [local, setLocal] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isNew = d.id === null;
  const set = (k: keyof Draft) => (e: { target: { value: string } }) => setD((s) => ({ ...s, [k]: e.target.value }));
  const err = (k: string) => local[k] ?? act.fields[k];

  async function save() {
    const errs: Record<string, string> = {};
    const code = d.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) errs.code = "Use 3 to 30 letters and numbers, no spaces.";
    const optional = (key: keyof Draft, min: number, message: string): number | null => {
      const raw = String(d[key]).trim();
      if (raw === "") return null;
      const n = toInt(raw);
      if (n === null || n < min) {
        errs[key] = message;
        return null;
      }
      return n;
    };
    let value = 0;
    if (d.type !== "free_delivery") {
      const n = toInt(d.value);
      if (d.type === "percent" && (n === null || n < 1 || n > 90)) errs.value = "Percentage must be between 1 and 90.";
      else if (d.type === "fixed" && (n === null || n < 1)) errs.value = "Enter the discount in whole rupees.";
      else value = n ?? 0;
    }
    const minSpend = optional("minSpend", 0, "Enter whole rupees, 0 or more.") ?? 0;
    const maxDiscount = d.type === "percent" ? optional("maxDiscount", 0, "Enter whole rupees.") : null;
    const totalLimit = optional("totalLimit", 1, "Enter 1 or more, or leave empty for no limit.");
    const perPhoneLimit = optional("perPhoneLimit", 1, "Enter 1 or more, or leave empty for no limit.");
    const startsAt = pkLocalToIso(d.startsAt);
    const endsAt = pkLocalToIso(d.endsAt);
    if (startsAt && endsAt && startsAt >= endsAt) errs.endsAt = "The end must be after the start.";
    setLocal(errs);
    if (Object.keys(errs).length) return;
    const body = { code, type: d.type, value, minSpend, maxDiscount, startsAt, endsAt, totalLimit, perPhoneLimit, active: d.active, note: d.note.trim() };
    const r = await act.run("save", () => (isNew ? call("/admin/coupons", { method: "POST", body }) : call(`/admin/coupons/${d.id}`, { method: "PUT", body })));
    if (r !== undefined) onDone(isNew ? `Coupon ${code} created` : `Coupon ${code} saved`);
  }

  async function remove() {
    const r = await act.run("delete", () => call<{ ok: boolean; deactivated?: boolean }>(`/admin/coupons/${d.id}`, { method: "DELETE" }));
    if (r) onDone(r.deactivated ? `${d.code} has been used, so it was turned off and kept for your records` : `Coupon ${d.code} deleted`);
  }

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        title={isNew ? "New coupon" : `Coupon ${d.code}`}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            {isNew ? <span /> : (
              <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={act.busy !== null}>
                Delete
              </Button>
            )}
            <Button loading={act.busy === "save"} loadingText="Saving…" onClick={() => void save()}>
              {isNew ? "Create coupon" : "Save changes"}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input label="Code" value={d.code} maxLength={30} disabled={!isNew} autoCapitalize="characters" autoComplete="off" onChange={(e) => setD((s) => ({ ...s, code: e.target.value.toUpperCase() }))} hint={isNew ? "What the customer types, such as EID10. It can't be changed later." : "The code can't be changed. Create a new coupon for a new code."} error={err("code") ?? (act.error?.includes("already exists") ? act.error : null)} />
          <Select label="What it gives" value={d.type} onChange={(e) => setD((s) => ({ ...s, type: e.target.value as CouponType }))} error={err("type")}>
            <option value="percent">A percentage off</option>
            <option value="fixed">A fixed amount off</option>
            <option value="free_delivery">Free delivery</option>
          </Select>
          {d.type !== "free_delivery" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label={d.type === "percent" ? "Percentage off" : "Amount off (Rs)"} inputMode="numeric" value={d.value} onChange={set("value")} error={err("value")} />
              {d.type === "percent" && <Input label="Most it can take off (Rs)" optional inputMode="numeric" value={d.maxDiscount} onChange={set("maxDiscount")} error={err("maxDiscount")} />}
            </div>
          )}
          <Input label="Minimum spend (Rs)" inputMode="numeric" value={d.minSpend} onChange={set("minSpend")} hint="Use 0 for no minimum." error={err("minSpend")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Uses in total" optional inputMode="numeric" value={d.totalLimit} onChange={set("totalLimit")} hint="Empty means no limit." error={err("totalLimit")} />
            <Input label="Uses per phone number" optional inputMode="numeric" value={d.perPhoneLimit} onChange={set("perPhoneLimit")} hint="Empty means no limit." error={err("perPhoneLimit")} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Starts" optional type="datetime-local" value={d.startsAt} onChange={set("startsAt")} hint="Pakistan time" error={err("startsAt")} />
            <Input label="Ends" optional type="datetime-local" value={d.endsAt} onChange={set("endsAt")} hint="Pakistan time" error={err("endsAt")} />
          </div>
          <Input label="Note for yourself" optional maxLength={200} value={d.note} onChange={set("note")} error={err("note")} />
          <Toggle label="Customers can use this code" checked={d.active} onChange={(v) => setD((s) => ({ ...s, active: v }))} />
          {act.error && !confirmDelete && <Notice tone="error">{act.error}</Notice>}
        </div>
      </Dialog>
      <Confirm open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={() => void remove()} title={`Delete ${d.code}?`} confirmLabel="Delete coupon" loading={act.busy === "delete"} error={act.error}>
        <p>Customers will no longer be able to use this code. If it has already been used on an order, it is turned off and kept so your reports still add up.</p>
      </Confirm>
    </>
  );
}
