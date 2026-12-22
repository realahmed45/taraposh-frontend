"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice, Select } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Badge, Chips, Confirm, Empty, ListState, Loading, PageHeader, Pager, Thumb } from "@/components/admin/ui";
import { call, errorMessage } from "@/lib/client";
import { cx, priceRange, timeAgo } from "@/lib/format";
import { qs, toInt, useAction, useLoad } from "@/lib/admin/hooks";
import type { Tone } from "@/lib/admin/labels";
import type { AdminProduct, Category, ProductRow } from "@/lib/admin/types";
import { categoryOptions } from "@/components/admin/products/helpers";

type StatusFilter = "" | "draft" | "published" | "scheduled" | "archived";

const STATUS_TONE: Record<ProductRow["status"], Tone> = { draft: "neutral", published: "success", scheduled: "warning", archived: "error" };
const STATUS_LABEL: Record<ProductRow["status"], string> = { draft: "Draft", published: "Published", scheduled: "Scheduled", archived: "Archived" };

interface ListAnswer {
  products: ProductRow[];
  total: number;
  pages: number;
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<Loading rows={6} />}>
      <ProductsScreen />
    </Suspense>
  );
}

function ProductsScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const toast = useToast();

  const urlQ = params.get("q") ?? "";
  const rawStatus = params.get("status") ?? "";
  const status: StatusFilter = rawStatus === "draft" || rawStatus === "published" || rawStatus === "scheduled" || rawStatus === "archived" ? rawStatus : "";
  const category = /^[a-f0-9]{24}$/.test(params.get("category") ?? "") ? (params.get("category") as string) : "";
  const page = Math.max(1, Number(params.get("page")) || 1);

  const [q, setQ] = useState(urlQ);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function go(next: { q?: string; status?: string; category?: string; page?: number }, wait = 0) {
    if (timer.current) clearTimeout(timer.current);
    const merged = { q: urlQ, status, category, page: 1, ...next };
    const url = `${pathname}${qs({ q: merged.q.trim(), status: merged.status, category: merged.category, page: merged.page > 1 ? merged.page : "" })}`;
    if (wait) timer.current = setTimeout(() => router.replace(url, { scroll: false }), wait);
    else router.replace(url, { scroll: false });
  }

  const { data, loading, error, reload } = useLoad<ListAnswer>(`/admin/catalog/products${qs({ q: urlQ, status, category, page, perPage: 40 })}`);
  const cats = useLoad<{ categories: Category[] }>("/admin/catalog/categories");
  const rows = data?.products ?? [];

  const [selected, setSelected] = useState<string[]>([]);
  const visibleSelected = selected.filter((id) => rows.some((r) => r.id === id));
  const allSelected = rows.length > 0 && visibleSelected.length === rows.length;
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const [bulkOpen, setBulkOpen] = useState(false);
  const [archive, setArchive] = useState<ProductRow | null>(null);
  const act = useAction();
  const [rowBusy, setRowBusy] = useState<string | null>(null);

  async function duplicate(p: ProductRow) {
    setRowBusy(p.id);
    try {
      const copy = await call<AdminProduct>(`/admin/catalog/products/${p.id}/duplicate`, { method: "POST" });
      toast("Copy made. It is saved as a draft.");
      router.push(`/admin/products/${copy._id}`);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setRowBusy(null);
    }
  }

  async function setStatus(p: ProductRow, next: "archived" | "draft") {
    const r = await act.run("status", () => call<AdminProduct>(`/admin/catalog/products/${p.id}`, { method: "PUT", body: { status: next } }));
    if (r) {
      toast(next === "archived" ? `${p.title} is archived.` : `${p.title} is back as a draft.`);
      setArchive(null);
      reload();
    }
  }

  async function restore(p: ProductRow) {
    setRowBusy(p.id);
    try {
      await call<AdminProduct>(`/admin/catalog/products/${p.id}`, { method: "PUT", body: { status: "draft" } });
      toast(`${p.title} is back as a draft.`);
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setRowBusy(null);
    }
  }

  const filtered = !!urlQ || !!status || !!category;

  return (
    <>
      <PageHeader
        title="Products"
        sub={data ? `${data.total} ${data.total === 1 ? "piece" : "pieces"}` : undefined}
        actions={
          <>
            <ButtonLink href="/admin/products/import" variant="secondary">
              Import CSV
            </ButtonLink>
            <ButtonLink href="/admin/products/new">New product</ButtonLink>
          </>
        }
      />

      <div className="mb-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
          <Input label="Search by name or SKU" type="search" value={q} onChange={(e) => { setQ(e.target.value); go({ q: e.target.value }, 350); }} placeholder="e.g. jhumka" autoComplete="off" enterKeyHint="search" />
          <Select label="Category" value={category} onChange={(e) => go({ category: e.target.value })}>
            <option value="">All categories</option>
            {categoryOptions(cats.data?.categories ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        </div>
        <Chips<StatusFilter>
          label="Status"
          value={status}
          onChange={(s) => go({ status: s })}
          options={[
            { value: "", label: "All active" },
            { value: "draft", label: "Drafts" },
            { value: "published", label: "Published" },
            { value: "scheduled", label: "Scheduled" },
            { value: "archived", label: "Archived" },
          ]}
        />
      </div>

      <ListState
        loading={loading}
        error={error}
        onRetry={reload}
        hasData={!!data}
        isEmpty={rows.length === 0}
        rows={6}
        empty={
          filtered ? (
            <Empty
              action={
                <Button variant="secondary" onClick={() => { setQ(""); go({ q: "", status: "", category: "" }); }}>
                  Clear filters
                </Button>
              }
            >
              No products match these filters.
            </Empty>
          ) : (
            <Empty action={<ButtonLink href="/admin/products/new">Add your first product</ButtonLink>}>Your pieces will be listed here with their price and stock.</Empty>
          )
        }
      >
        <div className="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-2">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
            <input type="checkbox" className="size-5 accent-raat" checked={allSelected} onChange={() => setSelected(allSelected ? [] : rows.map((r) => r.id))} />
            {visibleSelected.length ? `${visibleSelected.length} selected` : "Select all on this page"}
          </label>
          {visibleSelected.length > 0 && (
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setSelected([])}>
                Clear
              </Button>
              <Button variant="night" onClick={() => setBulkOpen(true)}>
                Edit {visibleSelected.length} together
              </Button>
            </div>
          )}
        </div>

        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
          {rows.map((p) => (
            <li key={p.id} className={cx("flex items-start gap-3 p-3 sm:items-center", visibleSelected.includes(p.id) && "bg-chaandi/60")}>
              <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
                <span className="sr-only">Select {p.title}</span>
                <input type="checkbox" className="size-5 accent-raat" checked={selected.includes(p.id)} onChange={() => toggle(p.id)} />
              </label>
              <Link href={`/admin/products/${p.id}`} className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                <Thumb src={p.image} size={48} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.title}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
                    <Badge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Badge>
                    {p.isDemo && <Badge tone="warning">Demo</Badge>}
                    <span className="tnum">{p.variants > 0 ? priceRange(p.priceMin, p.priceMax) : "No price yet"}</span>
                  </span>
                  <span className="tnum mt-0.5 block text-sm text-ink-muted">
                    {p.fulfilment === "made_to_order" ? (
                      <span>Made to order</span>
                    ) : (
                      <>
                        <span className={cx(p.available === 0 && p.variants > 0 && "font-semibold text-error")}>{p.available} available</span>
                        {p.reserved > 0 ? ` · ${p.reserved} reserved` : ""}
                      </>
                    )} · {p.variants} {p.variants === 1 ? "variant" : "variants"} · edited {timeAgo(p.updatedAt)}
                  </span>
                </span>
              </Link>
              <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
                <Button variant="ghost" size="sm" className="min-h-11" loading={rowBusy === p.id} disabled={rowBusy !== null} onClick={() => void duplicate(p)}>
                  Duplicate
                </Button>
                {p.status === "archived" ? (
                  <Button variant="ghost" size="sm" className="min-h-11" disabled={rowBusy !== null} onClick={() => void restore(p)}>
                    Restore
                  </Button>
                ) : (
                  <Button variant="ghost" size="sm" className="min-h-11 text-error" disabled={rowBusy !== null} onClick={() => { act.clear(); setArchive(p); }}>
                    Archive
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
        <Pager page={page} pages={data?.pages ?? 1} onPage={(p) => go({ page: p })} />
      </ListState>

      <Confirm
        open={!!archive}
        onClose={() => setArchive(null)}
        onConfirm={() => archive && void setStatus(archive, "archived")}
        title="Archive this product?"
        confirmLabel="Archive"
        loading={act.busy === "status"}
        error={act.error}
      >
        <p>
          <span className="font-semibold">{archive?.title}</span> will leave the shop straight away. Past orders keep it, and you can restore it from the Archived filter.
        </p>
      </Confirm>

      <BulkDialog
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        ids={visibleSelected}
        categories={cats.data?.categories ?? []}
        onDone={(msg) => {
          toast(msg);
          setBulkOpen(false);
          setSelected([]);
          reload();
        }}
        onPartial={reload}
      />
    </>
  );
}

type BulkKind = "price" | "category" | "status" | "stock";
type PriceMode = "set" | "up_percent" | "down_percent" | "up_amount" | "down_amount";

function BulkDialog({ open, onClose, ids, categories, onDone, onPartial }: { open: boolean; onClose: () => void; ids: string[]; categories: Category[]; onDone: (message: string) => void; onPartial: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={`Edit ${ids.length} ${ids.length === 1 ? "product" : "products"} together`} side="bottom">
      {open && <BulkForm ids={ids} categories={categories} onClose={onClose} onDone={onDone} onPartial={onPartial} />}
    </Dialog>
  );
}

function BulkForm({ ids, categories, onClose, onDone, onPartial }: { ids: string[]; categories: Category[]; onClose: () => void; onDone: (message: string) => void; onPartial: () => void }) {
  const [kind, setKind] = useState<BulkKind>("price");
  const [priceMode, setPriceMode] = useState<PriceMode>("set");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [replaceCats, setReplaceCats] = useState(false);
  const [status, setStatus] = useState<"draft" | "published" | "archived">("published");
  const [stock, setStock] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failures, setFailures] = useState<string[]>([]);
  const act = useAction();
  const n = ids.length;
  const things = n === 1 ? "product" : "products";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    setFailures([]);

    if (kind === "price") {
      const v = Number(amount.replace(/[,\s]/g, ""));
      if (!amount.trim() || !Number.isFinite(v) || v < 0) return setLocalError("Enter a number, 0 or more.");
      if (priceMode !== "up_percent" && priceMode !== "down_percent" && !Number.isInteger(v)) return setLocalError("Prices are whole rupees.");
      if (priceMode === "down_percent" && v > 100) return setLocalError("A price can't drop by more than 100%.");
      const priceAdjust =
        priceMode === "set" ? { type: "set" as const, value: v } : priceMode === "up_percent" ? { type: "percent" as const, value: v } : priceMode === "down_percent" ? { type: "percent" as const, value: -v } : priceMode === "up_amount" ? { type: "amount" as const, value: v } : { type: "amount" as const, value: -v };
      const r = await act.run("bulk", () => call<unknown>("/admin/catalog/products/bulk", { body: { ids, priceAdjust } }));
      if (r !== undefined) onDone(`Prices updated on ${n} ${things}.`);
      return;
    }

    if (kind === "category") {
      if (!categoryId) return setLocalError("Choose a category.");
      const r = await act.run("bulk", () => call<unknown>("/admin/catalog/products/bulk", { body: { ids, categoryId, addCategory: !replaceCats } }));
      if (r !== undefined) onDone(`Category updated on ${n} ${things}.`);
      return;
    }

    if (kind === "status") {
      const r = await act.run("bulk", () => call<unknown>("/admin/catalog/products/bulk", { body: { ids, status } }));
      if (r !== undefined) onDone(`${n} ${things} set to ${status}.`);
      return;
    }

    // Stock: the bulk endpoint doesn't cover it, so each variant is counted through the stock service.
    const onHand = toInt(stock);
    if (onHand === null || onHand < 0) return setLocalError("Enter a whole number, 0 or more.");
    const failed: string[] = [];
    await act.run("bulk", async () => {
      setProgress({ done: 0, total: n });
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i] as string;
        try {
          const p = await call<AdminProduct>(`/admin/catalog/products/${id}`);
          for (const v of p.variants) {
            try {
              await call<unknown>(`/admin/catalog/stock/${v._id}`, { body: { type: "set", onHand, note: "Stock count (bulk edit)" } });
            } catch (err) {
              failed.push(`${p.title} (${v.sku}): ${errorMessage(err)}`);
            }
          }
        } catch (err) {
          failed.push(errorMessage(err));
        }
        setProgress({ done: i + 1, total: n });
      }
    });
    setProgress(null);
    if (failed.length) {
      setFailures(failed);
      onPartial();
    } else onDone(`Stock set to ${onHand} on ${n} ${things}.`);
  }

  const busy = act.busy !== null;

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
      <Chips<BulkKind>
        label="What to change"
        value={kind}
        onChange={(k) => { setKind(k); setLocalError(null); setFailures([]); act.clear(); }}
        options={[
          { value: "price", label: "Price" },
          { value: "stock", label: "Stock" },
          { value: "category", label: "Category" },
          { value: "status", label: "Status" },
        ]}
      />

      {kind === "price" && (
        <>
          <Select label="How" value={priceMode} onChange={(e) => setPriceMode(e.target.value as PriceMode)}>
            <option value="set">Set every price to</option>
            <option value="up_percent">Raise by a percentage</option>
            <option value="down_percent">Lower by a percentage</option>
            <option value="up_amount">Raise by rupees</option>
            <option value="down_amount">Lower by rupees</option>
          </Select>
          <Input label={priceMode.endsWith("percent") ? "Percent" : "Rupees"} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={localError} hint="Applies to every variant. A compare-at price that is no longer higher is removed." autoComplete="off" />
        </>
      )}

      {kind === "stock" && <Input label="Set on hand to" inputMode="numeric" pattern="[0-9]*" value={stock} onChange={(e) => setStock(e.target.value)} error={localError} hint="Every variant of the selected products gets this count. Each change is kept in the stock history." autoComplete="off" />}

      {kind === "category" && (
        <>
          <Select label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} error={localError}>
            <option value="">Choose a category</option>
            {categoryOptions(categories).map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
          <Select label="How" value={replaceCats ? "replace" : "add"} onChange={(e) => setReplaceCats(e.target.value === "replace")}>
            <option value="add">Add to this category, keep the others</option>
            <option value="replace">Move to this category only</option>
          </Select>
        </>
      )}

      {kind === "status" && (
        <Select label="New status" value={status} onChange={(e) => setStatus(e.target.value as "draft" | "published" | "archived")} hint={status === "archived" ? "Archived products leave the shop straight away. You can restore them later." : status === "published" ? "Published products show in the shop straight away." : "Drafts are hidden from the shop."}>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </Select>
      )}

      {progress && (
        <p role="status" className="tnum text-sm text-ink-muted">
          Updating {progress.done} of {progress.total}…
        </p>
      )}
      {act.error && <Notice tone="error">{act.error}</Notice>}
      {failures.length > 0 && (
        <Notice tone="error" title={`${failures.length} could not be updated`}>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {failures.slice(0, 12).map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
          {failures.length > 12 && <p className="mt-1">And {failures.length - 12} more.</p>}
        </Notice>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          Close
        </Button>
        <Button type="submit" variant={kind === "status" && status === "archived" ? "danger" : "primary"} loading={busy} loadingText="Saving…">
          {kind === "status" && status === "archived" ? `Archive ${n} ${things}` : `Update ${n} ${things}`}
        </Button>
      </div>
    </form>
  );
}
