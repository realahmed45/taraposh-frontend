"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Badge, Card, PageHeader } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { cx, rs } from "@/lib/format";
import { useAction } from "@/lib/admin/hooks";

interface ImportRow {
  row: number;
  title: string;
  sku: string;
  price: number;
  stock: number;
  category: string;
  variant: string;
  errors: string[];
}

interface ImportAnswer {
  ok: boolean;
  error?: string;
  committed?: boolean;
  productCount?: number;
  variantCount?: number;
  errorCount?: number;
  columns: string[];
  rows: ImportRow[];
}

const COLUMNS = ["title", "sku", "price", "stock", "category", "variant", "cost", "vendor", "vendor_sku", "description", "material", "plating", "compare_at_price"];

const COLUMN_HELP: Record<string, string> = {
  title: "The name of the piece. Needed.",
  sku: "Your own code for this exact piece. Needed, and never repeated.",
  price: "Whole rupees, like 1450. Needed.",
  stock: "How many you have now.",
  category: "Must match a category name you already have.",
  variant: "Colour or size, like Green or 2.6.",
  cost: "What one piece costs you, for profit reports.",
  vendor: "Who you buy it from.",
  vendor_sku: "The vendor's code.",
  description: "What the customer reads.",
  material: "For example brass.",
  plating: "For example gold plated.",
  compare_at_price: "Only if it was genuinely charged before. Must be higher than the price.",
};

function downloadTemplate() {
  const example = ["Meena Jhumka", "DS-MJ-GRN", "1450", "6", "Earrings", "Green", "620", "Anarkali Traders", "AT-118", "Hand painted meenakari jhumka.", "Brass", "Gold plated", ""];
  const example2 = ["Meena Jhumka", "DS-MJ-RED", "1450", "4", "Earrings", "Red", "620", "Anarkali Traders", "AT-119", "", "", "", ""];
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const csv = `\uFEFF${[COLUMNS, example, example2].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "dassitare-products-template.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ImportPage() {
  const toast = useToast();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportAnswer | null>(null);
  const [done, setDone] = useState<ImportAnswer | null>(null);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const act = useAction();

  async function send(f: File, commit: boolean) {
    const form = new FormData();
    form.append("commit", commit ? "true" : "false");
    form.append("file", f, f.name);
    return call<ImportAnswer>("/admin/catalog/products/import/csv", { form });
  }

  async function check(f: File | undefined) {
    if (!f) return;
    setFile(f);
    setPreview(null);
    setDone(null);
    setOnlyErrors(false);
    const r = await act.run("check", () => send(f, false));
    if (r) setPreview(r);
    if (input.current) input.current.value = "";
  }

  async function commit() {
    if (!file) return;
    const r = await act.run("commit", () => send(file, true));
    if (!r) return;
    if (r.committed) {
      setDone(r);
      setPreview(null);
      setFile(null);
      toast(`Imported ${r.productCount ?? 0} product${r.productCount === 1 ? "" : "s"} as drafts.`);
    } else {
      // Something changed since the check (for example a SKU was taken): show the fresh errors.
      setPreview(r);
    }
  }

  function reset() {
    setFile(null);
    setPreview(null);
    setDone(null);
    act.clear();
  }

  const rows = preview?.rows ?? [];
  const shown = onlyErrors ? rows.filter((r) => r.errors.length) : rows;
  const errorCount = preview?.errorCount ?? rows.filter((r) => r.errors.length).length;
  const canImport = !!preview && preview.ok && rows.length > 0;

  return (
    <>
      <PageHeader title="Import products" back="/admin/products" backLabel="Products" sub="Add many pieces at once from a spreadsheet saved as CSV." />

      <div className="space-y-5">
        <Card title="1. Prepare your file">
          <ul className="list-disc space-y-1.5 pl-5 text-[15px]">
            <li>One row for each piece you count separately. Rows with the same title become variants of one product.</li>
            <li>Everything is saved as a draft, so nothing shows in the shop until you publish it.</li>
            <li>Nothing is saved until you have seen every row and tapped Import.</li>
          </ul>
          <details className="mt-3">
            <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-semibold">What each column means</summary>
            <dl className="mt-1 divide-y divide-line text-sm">
              {COLUMNS.map((c) => (
                <div key={c} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-4">
                  <dt className="w-40 shrink-0 font-semibold tnum">{c}</dt>
                  <dd className="text-ink-muted">{COLUMN_HELP[c]}</dd>
                </div>
              ))}
            </dl>
          </details>
          <Button variant="secondary" className="mt-3" onClick={downloadTemplate}>
            Download a template
          </Button>
        </Card>

        <Card title="2. Choose the file">
          <label htmlFor={inputId} className="mb-1.5 block text-sm font-semibold">
            CSV file
          </label>
          <input id={inputId} ref={input} type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => void check(e.target.files?.[0])} />
          <div className="flex flex-wrap items-center gap-3">
            <Button variant={preview || done ? "secondary" : "primary"} loading={act.busy === "check"} loadingText="Checking…" disabled={act.busy !== null} onClick={() => input.current?.click()}>
              {file ? "Choose another file" : "Choose CSV file"}
            </Button>
            {file && <span className="min-w-0 break-all text-sm text-ink-muted">{file.name}</span>}
          </div>
          {act.error && <Notice tone="error" className="mt-3">{act.error}</Notice>}
          {preview?.error && <Notice tone="error" title="This file can't be read yet" className="mt-3">{preview.error}</Notice>}
        </Card>

        {done && (
          <Notice tone="success" title="Import finished">
            <p>
              {done.productCount ?? 0} product{done.productCount === 1 ? "" : "s"} saved as drafts from {done.variantCount ?? 0} row{done.variantCount === 1 ? "" : "s"}. Products whose title already exists were left alone.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <ButtonLink href="/admin/products?status=draft">See the drafts</ButtonLink>
              <Button variant="secondary" onClick={reset}>
                Import another file
              </Button>
            </div>
          </Notice>
        )}

        {preview && !preview.error && (
          <Card
            title="3. Check every row"
            actions={
              errorCount > 0 ? (
                <Button variant="ghost" size="sm" className="min-h-11" onClick={() => setOnlyErrors((v) => !v)}>
                  {onlyErrors ? "Show all rows" : "Show only rows to fix"}
                </Button>
              ) : undefined
            }
          >
            <div className="mb-3 flex flex-wrap gap-2 text-sm">
              <Badge>{preview.productCount ?? 0} products</Badge>
              <Badge>{preview.variantCount ?? rows.length} rows</Badge>
              <Badge tone={errorCount ? "error" : "success"}>{errorCount ? `${errorCount} to fix` : "No problems"}</Badge>
            </div>
            {errorCount > 0 && (
              <Notice tone="warning" title="Fix these rows in your spreadsheet, then choose the file again" className="mb-3">
                Nothing has been saved. The row number matches the row in your spreadsheet.
              </Notice>
            )}

            {/* Phones: stacked cards */}
            <ul className="space-y-2 md:hidden">
              {shown.map((r) => (
                <li key={r.row} className={cx("rounded-md border p-3", r.errors.length ? "border-error/40 bg-error-bg" : "border-line")}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="min-w-0 break-words font-semibold">{r.title || "No title"}</p>
                    <span className="tnum shrink-0 text-xs text-ink-muted">Row {r.row}</span>
                  </div>
                  <p className="tnum mt-0.5 break-words text-sm text-ink-muted">
                    {r.sku || "No SKU"}
                    {r.variant ? ` · ${r.variant}` : ""} · {Number.isFinite(r.price) ? rs(r.price) : "No price"} · {Number.isFinite(r.stock) ? r.stock : 0} in stock
                    {r.category ? ` · ${r.category}` : ""}
                  </p>
                  {r.errors.length > 0 && (
                    <ul className="mt-1.5 space-y-0.5 text-sm font-medium text-error">
                      {r.errors.map((e) => (
                        <li key={e}>{e}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>

            {/* Wider screens: a table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-ink-muted">
                    <th scope="col" className="py-2 pr-3 font-semibold">Row</th>
                    <th scope="col" className="py-2 pr-3 font-semibold">Title</th>
                    <th scope="col" className="py-2 pr-3 font-semibold">SKU</th>
                    <th scope="col" className="py-2 pr-3 font-semibold">Variant</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Price</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Stock</th>
                    <th scope="col" className="py-2 pr-3 font-semibold">Category</th>
                    <th scope="col" className="py-2 font-semibold">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.row} className={cx("border-b border-line align-top", r.errors.length > 0 && "bg-error-bg")}>
                      <td className="tnum py-2 pr-3">{r.row}</td>
                      <td className="py-2 pr-3 font-semibold">{r.title || "No title"}</td>
                      <td className="tnum py-2 pr-3">{r.sku}</td>
                      <td className="py-2 pr-3">{r.variant}</td>
                      <td className="tnum py-2 pr-3 text-right">{Number.isFinite(r.price) ? rs(r.price) : ""}</td>
                      <td className="tnum py-2 pr-3 text-right">{Number.isFinite(r.stock) ? r.stock : ""}</td>
                      <td className="py-2 pr-3">{r.category}</td>
                      <td className="py-2">
                        {r.errors.length ? (
                          <ul className="space-y-0.5 font-medium text-error">
                            {r.errors.map((e) => (
                              <li key={e}>{e}</li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-success">Ready</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
              <Button variant="ghost" onClick={reset} disabled={act.busy !== null}>
                Start again
              </Button>
              <Button onClick={() => void commit()} disabled={!canImport} loading={act.busy === "commit"} loadingText="Importing…">
                Import {preview.productCount ?? 0} product{preview.productCount === 1 ? "" : "s"}
              </Button>
            </div>
          </Card>
        )}

        {!preview && !done && act.busy === null && (
          <p className="text-sm text-ink-muted">
            Adding just one or two pieces? It is quicker to <Link href="/admin/products/new" className="font-semibold text-raat underline underline-offset-2">add a product by hand</Link>.
          </p>
        )}
      </div>
    </>
  );
}
