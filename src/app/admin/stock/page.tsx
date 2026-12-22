"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice, inputClass } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Badge, Check, Empty, ListState, Loading, PageHeader, Thumb } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { cx, pkDate, rs } from "@/lib/format";
import { qs, toInt, useAction, useLoad } from "@/lib/admin/hooks";
import { MOVEMENT_LABEL, humanize } from "@/lib/admin/labels";
import type { StockRow } from "@/lib/admin/types";

interface StockAnswer {
  variant: { id: string; onHand: number; reserved: number; available: number };
}

interface Movement {
  _id: string;
  onHandDelta: number;
  reservedDelta: number;
  inspectionDelta: number;
  reason: string;
  actorName: string;
  vendor?: string;
  unitCost?: number;
  note?: string;
  onHandAfter?: number;
  availableAfter?: number;
  createdAt: string;
}

type Patch = (id: string, change: Partial<StockRow>) => void;

export default function StockPage() {
  return (
    <Suspense fallback={<Loading rows={6} />}>
      <StockScreen />
    </Suspense>
  );
}

function StockScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const urlQ = params.get("q") ?? "";
  const low = params.get("low") === "1";
  const [q, setQ] = useState(urlQ);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep the address in step with the search box, so a search can be shared or reopened.
  function go(nextQ: string, nextLow: boolean, wait = 0) {
    if (timer.current) clearTimeout(timer.current);
    const url = `${pathname}${qs({ q: nextQ.trim(), low: nextLow ? "1" : "" })}`;
    if (wait) timer.current = setTimeout(() => router.replace(url, { scroll: false }), wait);
    else router.replace(url, { scroll: false });
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const { data, loading, error, reload, setData } = useLoad<{ variants: StockRow[] }>(`/admin/catalog/stock${qs({ q: urlQ, low: low ? "1" : "", stocked: "1" })}`);
  const rows = data?.variants ?? [];

  const [receive, setReceive] = useState<StockRow | null>(null);
  const [damaged, setDamaged] = useState<StockRow | null>(null);
  const [history, setHistory] = useState<StockRow | null>(null);
  const [many, setMany] = useState(false);

  const patch: Patch = (id, change) =>
    setData((d) => ({
      variants: d.variants.map((v) => {
        if (v.id !== id) return v;
        const next = { ...v, ...change };
        return { ...next, low: next.available <= next.lowStockLevel };
      }),
    }));

  return (
    <>
      <PageHeader
        title="Stock"
        sub={many ? "Type the new counts down the list, then save them all at once." : "Type the new count and save. Every change is kept in the history."}
        actions={
          rows.length > 0 ? (
            <Button variant="secondary" aria-pressed={many} onClick={() => setMany((m) => !m)}>
              {many ? "Back to one at a time" : "Count many at once"}
            </Button>
          ) : undefined
        }
      />
      <div className="mb-4 space-y-1">
        <Input label="Search by name or SKU" type="search" value={q} onChange={(e) => { setQ(e.target.value); go(e.target.value, low, 350); }} placeholder="e.g. jhumka or DS-" autoComplete="off" enterKeyHint="search" />
        <Check label="Low stock only" checked={low} onChange={(v) => go(q, v)} />
      </div>

      <ListState
        loading={loading}
        error={error}
        onRetry={reload}
        hasData={!!data}
        isEmpty={rows.length === 0}
        rows={6}
        empty={
          urlQ || low ? (
            <Empty
              action={
                <Button variant="secondary" onClick={() => { setQ(""); go("", false); }}>
                  Show all stock
                </Button>
              }
            >
              {low && !urlQ ? "Nothing is running low right now." : "No pieces match that search."}
            </Empty>
          ) : (
            <Empty
              action={
                <Link href="/admin/products/new" className="inline-flex min-h-11 items-center rounded-md bg-rani px-5 font-semibold text-white hover:bg-rani-pressed">
                  Add a product
                </Link>
              }
            >
              Every piece you sell will be listed here with its count. Add your first product to begin.
            </Empty>
          )
        }
      >
        {many ? (
          <CountMany rows={rows} patch={patch} />
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {rows.map((v) => (
              <li key={v.id}>
                <StockCard row={v} patch={patch} onReceive={() => setReceive(v)} onDamaged={() => setDamaged(v)} onHistory={() => setHistory(v)} />
              </li>
            ))}
          </ul>
        )}
        {rows.length >= 300 && <p className="mt-3 text-sm text-ink-muted">Showing the first 300 pieces. Search to find the rest.</p>}
      </ListState>

      <ReceiveDialog row={receive} onClose={() => setReceive(null)} patch={patch} />
      <DamagedDialog row={damaged} onClose={() => setDamaged(null)} patch={patch} />
      <HistoryDialog row={history} onClose={() => setHistory(null)} />
    </>
  );
}

interface BulkAnswer {
  saved: number;
  results: { variantId: string; ok: boolean; error?: string; onHand?: number; reserved?: number; available?: number }[];
}

/**
 * Count many pieces at once: type new counts down the list, give one reason,
 * save them all. Each change is recorded in the history like a single count.
 * A line that can't be saved says why and stays filled in; the rest are saved.
 */
function CountMany({ rows, patch }: { rows: StockRow[]; patch: Patch }) {
  const toast = useToast();
  const act = useAction();
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [note, setNote] = useState("Stock count");
  const [noteError, setNoteError] = useState<string | null>(null);

  const typed = rows.filter((r) => (values[r.id] ?? "").trim() !== "");

  async function saveAll(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const items: { variantId: string; onHand: number }[] = [];
    for (const r of typed) {
      const n = toInt(values[r.id] ?? "");
      if (n === null || n < 0 || n > 100000) errs[r.id] = "Enter a whole number, 0 or more.";
      else if (n < r.reserved) errs[r.id] = `${r.reserved} are reserved for orders, so the count can't be lower than that.`;
      else items.push({ variantId: r.id, onHand: n });
    }
    const reason = note.trim();
    setNoteError(reason ? null : "Say why the counts changed, e.g. Monthly count.");
    setErrors(errs);
    if (!reason || Object.keys(errs).length || items.length === 0) return;

    const r = await act.run("bulk", () => call<BulkAnswer>("/admin/catalog/stock/bulk", { body: { note: reason, items } }));
    if (!r) return;
    const failed: Record<string, string> = {};
    const done: string[] = [];
    for (const x of r.results) {
      if (x.ok && x.onHand !== undefined && x.reserved !== undefined && x.available !== undefined) {
        patch(x.variantId, { onHand: x.onHand, reserved: x.reserved, available: x.available });
        done.push(x.variantId);
      } else failed[x.variantId] = x.error ?? "This one couldn't be saved. Please try again.";
    }
    setValues((v) => Object.fromEntries(Object.entries(v).filter(([id]) => !done.includes(id))));
    setErrors(failed);
    const bad = Object.keys(failed).length;
    if (r.saved) toast(`${r.saved} count${r.saved === 1 ? "" : "s"} saved${bad ? `, ${bad} not saved` : ""}.`, bad ? "error" : "success");
    else toast("None of the counts could be saved.", "error");
  }

  const errorCount = Object.keys(errors).length;

  return (
    <form onSubmit={(e) => void saveAll(e)} noValidate className="pb-44 lg:pb-32">
      <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
        {rows.map((r) => {
          const err = errors[r.id];
          return (
            <li key={r.id} className="px-3.5 py-2.5">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{r.title || "Untitled piece"}</p>
                  <p className="truncate text-sm text-ink-muted">
                    {r.label ? `${r.label} · ` : ""}
                    <span className="tnum">{r.sku}</span>
                  </p>
                  <p className="tnum text-sm text-ink-muted">
                    {r.onHand} on hand{r.reserved > 0 ? ` · ${r.reserved} reserved` : ""}
                  </p>
                </div>
                <div className="w-24 shrink-0">
                  <input
                    className={cx(inputClass, "tnum text-center", err ? "border-error" : "border-line")}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    enterKeyHint="next"
                    aria-label={`New count on hand for ${r.title || "piece"} ${r.label ?? ""} ${r.sku}`}
                    aria-invalid={!!err || undefined}
                    aria-describedby={err ? `count-err-${r.id}` : undefined}
                    placeholder={String(r.onHand)}
                    value={values[r.id] ?? ""}
                    onChange={(e) => {
                      const v = e.target.value;
                      setValues((s) => ({ ...s, [r.id]: v }));
                      if (err) setErrors((s) => Object.fromEntries(Object.entries(s).filter(([id]) => id !== r.id)));
                    }}
                  />
                </div>
              </div>
              {err && (
                <p id={`count-err-${r.id}`} role="alert" className="mt-1.5 text-sm text-error">
                  {err}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <div className="no-print fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-20 border-t border-line bg-white px-4 py-3 shadow-[0_-8px_24px_rgba(20,33,58,0.12)] lg:bottom-0 lg:left-64">
        <div className="mx-auto max-w-6xl">
          {(act.error || errorCount > 0) && (
            <p role="alert" className="mb-2 text-sm text-error">
              {act.error ?? `${errorCount} line${errorCount === 1 ? " needs" : "s need"} a look. They are marked in red in the list.`}
            </p>
          )}
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Input label="Reason for the change" value={note} onChange={(e) => { setNote(e.target.value); setNoteError(null); }} maxLength={300} error={noteError} autoComplete="off" />
            </div>
            <Button type="submit" className="min-h-12 shrink-0" loading={act.busy === "bulk"} loadingText="Saving…" disabled={typed.length === 0}>
              Save all{typed.length ? ` (${typed.length})` : ""}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

function Count({ label, value, tone }: { label: string; value: number; tone?: "low" }) {
  return (
    <div className="min-w-0 rounded-md bg-chaandi px-2 py-1.5 text-center">
      <p className={cx("tnum text-lg font-semibold leading-tight", tone === "low" && "text-error")}>{value}</p>
      <p className="truncate text-[11px] text-ink-muted">{label}</p>
    </div>
  );
}

function StockCard({ row, patch, onReceive, onDamaged, onHistory }: { row: StockRow; patch: Patch; onReceive: () => void; onDamaged: () => void; onHistory: () => void }) {
  const toast = useToast();
  const [qty, setQty] = useState("");
  const [level, setLevel] = useState(String(row.lowStockLevel));
  const [qtyError, setQtyError] = useState<string | null>(null);
  const [levelError, setLevelError] = useState<string | null>(null);
  const act = useAction();

  async function saveQty(e: FormEvent) {
    e.preventDefault();
    const n = toInt(qty);
    if (n === null || n < 0) return setQtyError("Enter a whole number, 0 or more.");
    if (n < row.reserved) return setQtyError(`${row.reserved} are reserved for orders, so the count can't be lower than that.`);
    setQtyError(null);
    const r = await act.run("qty", () => call<StockAnswer>(`/admin/catalog/stock/${row.id}`, { body: { type: "set", onHand: n, note: "Stock count" } }));
    if (r) {
      patch(row.id, { onHand: r.variant.onHand, reserved: r.variant.reserved, available: r.variant.available });
      setQty("");
      toast(`${row.sku} is now ${r.variant.onHand} on hand.`);
    }
  }

  async function saveLevel(e: FormEvent) {
    e.preventDefault();
    const n = toInt(level);
    if (n === null || n < 0 || n > 1000) return setLevelError("Enter a number from 0 to 1000.");
    setLevelError(null);
    const r = await act.run("level", () => call<{ ok: boolean }>(`/admin/catalog/stock/${row.id}/low-level`, { method: "PUT", body: { lowStockLevel: n } }));
    if (r) {
      patch(row.id, { lowStockLevel: n });
      toast("Low stock level saved.");
    }
  }

  const levelChanged = level.trim() !== String(row.lowStockLevel);

  return (
    <article className="rounded-lg border border-line bg-white p-3.5">
      <div className="flex items-start gap-3">
        <Thumb src={row.image} size={48} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            <Link href={`/admin/products/${row.productId}`} className="hover:underline">
              {row.title || "Untitled piece"}
            </Link>
          </p>
          <p className="truncate text-sm text-ink-muted">
            {row.label ? `${row.label} · ` : ""}
            <span className="tnum">{row.sku}</span>
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {row.low && <Badge tone={row.available === 0 ? "error" : "warning"}>{row.available === 0 ? "Sold out" : "Low stock"}</Badge>}
            {row.status && row.status !== "published" && <Badge>{humanize(row.status)}</Badge>}
          </div>
        </div>
      </div>

      <div className={cx("mt-3 grid gap-2", row.awaitingInspection > 0 ? "grid-cols-4" : "grid-cols-3")}>
        <Count label="On hand" value={row.onHand} />
        <Count label="Reserved" value={row.reserved} />
        <Count label="Available" value={row.available} tone={row.low ? "low" : undefined} />
        {row.awaitingInspection > 0 && <Count label="To inspect" value={row.awaitingInspection} />}
      </div>

      <form onSubmit={(e) => void saveQty(e)} className="mt-3 flex items-end gap-2" noValidate>
        <div className="min-w-0 flex-1">
          <Input label="New count on hand" inputMode="numeric" pattern="[0-9]*" value={qty} onChange={(e) => { setQty(e.target.value); setQtyError(null); }} placeholder={String(row.onHand)} autoComplete="off" />
        </div>
        <Button type="submit" className="min-h-12" loading={act.busy === "qty"} loadingText="Saving…" disabled={qty.trim() === "" || act.busy !== null}>
          Save
        </Button>
      </form>
      {(qtyError || (act.error && !levelError)) && (
        <p role="alert" className="mt-1.5 text-sm text-error">
          {qtyError ?? act.error}
        </p>
      )}

      <form onSubmit={(e) => void saveLevel(e)} className="mt-3 flex items-end gap-2" noValidate>
        <div className="min-w-0 flex-1">
          <Input label="Warn me when available is at or under" inputMode="numeric" pattern="[0-9]*" value={level} onChange={(e) => { setLevel(e.target.value); setLevelError(null); }} error={levelError} autoComplete="off" />
        </div>
        {levelChanged && (
          <Button type="submit" variant="secondary" className="min-h-12" loading={act.busy === "level"} loadingText="Saving…" disabled={act.busy !== null}>
            Save level
          </Button>
        )}
      </form>

      <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
        <Button variant="secondary" onClick={onReceive}>
          Receive stock
        </Button>
        <Button variant="ghost" onClick={onDamaged} disabled={row.available < 1}>
          Damaged
        </Button>
        <Button variant="ghost" onClick={onHistory}>
          History
        </Button>
      </div>
    </article>
  );
}

function ReceiveDialog({ row, onClose, patch }: { row: StockRow | null; onClose: () => void; patch: Patch }) {
  return (
    <Dialog open={!!row} onClose={onClose} title="Receive stock" side="bottom">
      {row && <ReceiveForm key={row.id} row={row} onClose={onClose} patch={patch} />}
    </Dialog>
  );
}

function ReceiveForm({ row, onClose, patch }: { row: StockRow; onClose: () => void; patch: Patch }) {
  const toast = useToast();
  const act = useAction();
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState(row.unitCost ? String(row.unitCost) : "");
  const [vendor, setVendor] = useState(row.vendor ?? "");
  const [note, setNote] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = toInt(qty);
    const c = cost.trim() === "" ? undefined : toInt(cost);
    const next: Record<string, string> = {};
    if (n === null || n < 1) next.qty = "Enter how many pieces arrived.";
    if (c === null || (c !== undefined && c < 0)) next.unitCost = "Enter the cost in whole rupees, or leave it empty.";
    setErrs(next);
    if (Object.keys(next).length || n === null) return;
    const r = await act.run("receive", () =>
      call<StockAnswer>(`/admin/catalog/stock/${row.id}`, {
        body: { type: "receive", qty: n, ...(c !== undefined && c !== null ? { unitCost: c } : {}), ...(vendor.trim() ? { vendor: vendor.trim() } : {}), note: note.trim() || "Received from vendor" },
      }),
    );
    if (r) {
      patch(row.id, { onHand: r.variant.onHand, reserved: r.variant.reserved, available: r.variant.available, ...(c !== undefined && c !== null ? { unitCost: c } : {}) });
      toast(`Added ${n} to ${row.sku}.`);
      onClose();
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
      <p className="text-[15px]">
        <span className="font-semibold">{row.title}</span>
        <span className="text-ink-muted">
          {row.label ? ` · ${row.label}` : ""} · <span className="tnum">{row.sku}</span>
        </span>
      </p>
      <Input label="Pieces received" inputMode="numeric" pattern="[0-9]*" value={qty} onChange={(e) => setQty(e.target.value)} error={errs.qty ?? act.fields.qty} autoComplete="off" />
      <Input label="Cost per piece (Rs)" optional inputMode="numeric" pattern="[0-9]*" value={cost} onChange={(e) => setCost(e.target.value)} error={errs.unitCost ?? act.fields.unitCost} hint="Used for profit reports. This becomes the piece's unit cost." autoComplete="off" />
      <Input label="Vendor" optional value={vendor} onChange={(e) => setVendor(e.target.value)} error={act.fields.vendor} maxLength={100} />
      <Input label="Note" optional value={note} onChange={(e) => setNote(e.target.value)} error={act.fields.note} maxLength={300} placeholder="e.g. bill number" />
      {act.error && <Notice tone="error">{act.error}</Notice>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose} disabled={act.busy !== null}>
          Close
        </Button>
        <Button type="submit" loading={act.busy !== null} loadingText="Adding…">
          Add to stock
        </Button>
      </div>
    </form>
  );
}

function DamagedDialog({ row, onClose, patch }: { row: StockRow | null; onClose: () => void; patch: Patch }) {
  return (
    <Dialog open={!!row} onClose={onClose} title="Remove damaged pieces">
      {row && <DamagedForm key={row.id} row={row} onClose={onClose} patch={patch} />}
    </Dialog>
  );
}

function DamagedForm({ row, onClose, patch }: { row: StockRow; onClose: () => void; patch: Patch }) {
  const toast = useToast();
  const act = useAction();
  const [qty, setQty] = useState("1");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = toInt(qty);
    if (n === null || n < 1) return setErr("Enter how many pieces are damaged.");
    if (n > row.available) return setErr(`Only ${row.available} can be removed. The rest are reserved for orders.`);
    setErr(null);
    const r = await act.run("damaged", () => call<StockAnswer>(`/admin/catalog/stock/${row.id}`, { body: { type: "damaged", qty: n, note: note.trim() || "Damaged" } }));
    if (r) {
      patch(row.id, { onHand: r.variant.onHand, reserved: r.variant.reserved, available: r.variant.available });
      toast(`Removed ${n} from ${row.sku}.`);
      onClose();
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
      <p className="text-[15px]">
        This takes pieces off sale for good. <span className="font-semibold">{row.title}</span>
        <span className="text-ink-muted">
          {row.label ? ` · ${row.label}` : ""} · <span className="tnum">{row.sku}</span>
        </span>
      </p>
      <Input label="Damaged pieces" inputMode="numeric" pattern="[0-9]*" value={qty} onChange={(e) => setQty(e.target.value)} error={err ?? act.fields.qty} autoComplete="off" />
      <Input label="What happened" optional value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="e.g. stone fell out" />
      {act.error && <Notice tone="error">{act.error}</Notice>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose} disabled={act.busy !== null}>
          Keep as it is
        </Button>
        <Button type="submit" variant="danger" loading={act.busy !== null} loadingText="Removing…">
          Remove from stock
        </Button>
      </div>
    </form>
  );
}

function signed(n: number) {
  return n > 0 ? `+${n}` : String(n);
}

function HistoryDialog({ row, onClose }: { row: StockRow | null; onClose: () => void }) {
  const { data, loading, error, reload } = useLoad<{ movements: Movement[] }>(row ? `/admin/catalog/stock/${row.id}/history` : null);
  const moves = data?.movements ?? [];
  return (
    <Dialog open={!!row} onClose={onClose} title="Stock history" side="bottom" wide>
      {row && (
        <>
          <p className="mb-3 text-[15px]">
            <span className="font-semibold">{row.title}</span>
            <span className="text-ink-muted">
              {row.label ? ` · ${row.label}` : ""} · <span className="tnum">{row.sku}</span>
            </span>
          </p>
          <ListState loading={loading} error={error} onRetry={reload} hasData={!!data} isEmpty={moves.length === 0} empty={<Empty>No changes yet. Counts, orders and deliveries from vendors will be listed here.</Empty>}>
            <ul className="divide-y divide-line">
              {moves.map((m) => (
                <li key={m._id} className="py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <p className="font-semibold">{MOVEMENT_LABEL[m.reason] ?? humanize(m.reason)}</p>
                    <p className="tnum text-sm text-ink-muted">{pkDate(m.createdAt, true)}</p>
                  </div>
                  <p className="tnum mt-0.5 text-sm">
                    {m.onHandDelta !== 0 && <span className="mr-3">On hand {signed(m.onHandDelta)}</span>}
                    {m.reservedDelta !== 0 && <span className="mr-3">Reserved {signed(m.reservedDelta)}</span>}
                    {m.inspectionDelta !== 0 && <span className="mr-3">To inspect {signed(m.inspectionDelta)}</span>}
                    {m.onHandAfter !== undefined && m.onHandAfter !== null && (
                      <span className="text-ink-muted">
                        Now {m.onHandAfter} on hand{m.availableAfter !== undefined && m.availableAfter !== null ? `, ${m.availableAfter} available` : ""}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-sm text-ink-muted">
                    By {m.actorName || "system"}
                    {m.vendor ? ` · from ${m.vendor}` : ""}
                    {m.unitCost !== undefined && m.unitCost !== null ? <span className="tnum"> · {rs(m.unitCost)} each</span> : null}
                    {m.note ? ` · ${m.note}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </ListState>
        </>
      )}
    </Dialog>
  );
}
