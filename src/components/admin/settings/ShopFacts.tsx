"use client";

import Link from "next/link";
import { useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Notice, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Badge, Card, ErrorState, Loading } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { useAction, useLoad } from "@/lib/admin/hooks";

interface SizeChart {
  unit: string;
  columns: string[];
  rows: { label: string; values: string[] }[];
}

type TextFact = "aboutUs" | "hours" | "glueHoldSeconds" | "soakMinutes" | "wearTimeTabs" | "wearTimeGlue" | "deliveryMajorDays" | "deliveryOtherDays" | "returnCourierPolicy" | "codRefundPolicy" | "taxWording";
type Facts = Record<TextFact, string> & { sizeChart: SizeChart };

interface FactItem {
  /** The placeholder name, written {{key}} in page text. */
  key: string;
  label: string;
  tab: "facts" | "business" | "shop" | "delivery";
  filled: boolean;
  usedOn: string[];
}

interface Overview {
  facts: Facts;
  items: FactItem[];
  unknown: { key: string; usedOn: string[] }[];
  bracketPages: string[];
}

const TAB_LABEL: Record<FactItem["tab"], string> = { facts: "Shop facts", business: "Business", shop: "Shop", delivery: "Delivery" };
const MAX_COLUMNS = 8;
const MAX_ROWS = 30;

/** Each text fact: its field, its placeholder, and the sentence it completes on the page. */
const FIELDS: { group: string; field: TextFact; key: string; label: string; max: number; long?: boolean; hint: string }[] = [
  { group: "About and contact", field: "aboutUs", key: "about_us", label: "Who we are", max: 1500, long: true, hint: "A few sentences about you, in your own words. Shown under “Who we are” on the About page." },
  { group: "About and contact", field: "hours", key: "hours", label: "Opening hours", max: 120, hint: "Shown as “Hours: …” on the Contact page." },
  { group: "Wear and care", field: "glueHoldSeconds", key: "glue_hold_seconds", label: "Seconds to hold each nail", max: 40, hint: "Completes “Keep holding for … seconds.”" },
  { group: "Wear and care", field: "soakMinutes", key: "soak_minutes", label: "Minutes to soak before removing", max: 40, hint: "Completes “Soaking takes about … minutes.”" },
  { group: "Wear and care", field: "wearTimeTabs", key: "wear_time_tabs", label: "Wear time with adhesive tabs", max: 120, hint: "Completes “With adhesive tabs: …”. Use what you found in your own testing." },
  { group: "Wear and care", field: "wearTimeGlue", key: "wear_time_glue", label: "Wear time with glue", max: 120, hint: "Completes “With glue: …”. Use what you found in your own testing." },
  { group: "Delivery", field: "deliveryMajorDays", key: "delivery_major_days", label: "Delivery days, major cities", max: 40, hint: "Completes “Major cities: usually … working days after you confirm.”" },
  { group: "Delivery", field: "deliveryOtherDays", key: "delivery_other_days", label: "Delivery days, other cities", max: 40, hint: "Completes “Other cities and towns: usually … working days.”" },
  { group: "Exchange and refunds", field: "returnCourierPolicy", key: "return_courier_policy", label: "Who pays the return courier", max: 400, long: true, hint: "One or two full sentences. Shown as a condition on the Exchange and returns page." },
  { group: "Exchange and refunds", field: "codRefundPolicy", key: "cod_refund_policy", label: "How cash on delivery orders are refunded", max: 400, long: true, hint: "Completes “Cash on delivery orders: …” under Refunds." },
  { group: "Prices", field: "taxWording", key: "tax_wording", label: "Tax wording", max: 120, hint: "Completes “They include … .” after “Prices are in Pakistani rupees.”" },
];
const GROUPS = [...new Set(FIELDS.map((f) => f.group))];

function cleanChart(c: SizeChart): SizeChart {
  const columns = c.columns.map((n) => n.trim());
  const rows = c.rows
    .map((r) => ({ label: r.label.trim(), values: columns.map((_, i) => (r.values[i] ?? "").trim()) }))
    // A row with nothing typed in it at all is not kept.
    .filter((r) => r.label || r.values.some(Boolean));
  return { unit: c.unit.trim(), columns, rows };
}

const rowComplete = (r: { label: string; values: string[] }, columns: number) => !!r.label.trim() && Array.from({ length: columns }, (_, i) => (r.values[i] ?? "").trim()).every(Boolean);

/** Where a fact is used, and what happens while it is empty. */
function Where({ item }: { item: FactItem | undefined }) {
  if (!item) return null;
  const pages = item.usedOn.join(", ");
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
      <Badge tone={item.filled ? "success" : "warning"}>{item.filled ? "Filled in" : "Empty"}</Badge>
      <span>
        {item.usedOn.length === 0 ? "Not used on any page right now." : item.filled ? `Used on: ${pages}.` : `Left off: ${pages}.`} In page text: <code className="break-all">{`{{${item.key}}}`}</code>
      </span>
    </span>
  );
}

/** Settings → Shop facts: the owner's own values for the info pages. */
export function ShopFactsSection() {
  const { data, error, reload } = useLoad<Overview>("/admin/shop-facts");
  if (!data) return error ? <ErrorState message={error} onRetry={reload} /> : <Loading rows={5} />;
  return <FactsForm data={data} loadError={error} onSaved={reload} />;
}

function FactsForm({ data, loadError, onSaved }: { data: Overview; loadError: string | null; onSaved: () => void }) {
  const toast = useToast();
  const act = useAction();
  const [f, setF] = useState<Facts>(data.facts);
  const [chartError, setChartError] = useState<string | null>(null);
  const item = (key: string) => data.items.find((i) => i.key === key);
  const chart = f.sizeChart;
  const setChart = (fn: (c: SizeChart) => SizeChart) => {
    setChartError(null);
    setF((s) => ({ ...s, sizeChart: fn(s.sizeChart) }));
  };

  const empty = data.items.filter((i) => !i.filled && i.usedOn.length > 0);
  const elsewhere = data.items.filter((i) => i.tab !== "facts");
  const shownRows = chart.rows.filter((r) => rowComplete(r, chart.columns.length)).length;

  async function save() {
    const cleaned = cleanChart(chart);
    if (cleaned.columns.some((c) => !c)) return setChartError("Name every column, or remove the ones you don't need.");
    if (cleaned.rows.some((r) => !r.label)) return setChartError("Give every row a name, such as S or Ring 7.");
    setChartError(null);
    const body: Record<string, unknown> = { sizeChart: cleaned };
    for (const x of FIELDS) body[x.field] = f[x.field].trim();
    const r = await act.run("save", () => call("/admin/settings", { method: "PUT", body: { facts: body } }));
    if (r !== undefined) {
      setF((s) => ({ ...s, sizeChart: cleaned }));
      toast("Shop facts saved");
      onSaved();
    }
  }

  const fieldError = (field: string) => act.fields[`facts.${field}`] ?? null;
  const chartFieldError = Object.keys(act.fields).find((k) => k.startsWith("facts.sizeChart"));

  return (
    <Card title="Shop facts">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <p className="text-[15px] text-ink-muted">
          Your own details for the info pages (About, Contact, Wear and care, Size guide, Delivery, Exchange and returns, Privacy, Terms) and the questions and answers. Type each one once here and the pages use it. While a
          fact is empty, the sentence that needs it is left off the page: customers never see a blank or a made-up value.
        </p>

        <div className="mt-4 space-y-3">
          {loadError && <Notice tone="error">{loadError}</Notice>}
          {empty.length > 0 ? (
            <Notice tone="warning" title={`${empty.length} ${empty.length === 1 ? "fact is" : "facts are"} still empty`}>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {empty.map((i) => (
                  <li key={i.key}>
                    <span className="font-semibold">{i.label}</span>: left off {i.usedOn.join(", ")}
                    {i.tab !== "facts" && (
                      <>
                        {" "}
                        (set it in{" "}
                        <Link href={`/admin/settings?tab=${i.tab}`} className="font-semibold underline underline-offset-2">
                          {TAB_LABEL[i.tab]}
                        </Link>
                        )
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </Notice>
          ) : (
            <Notice tone="success" title="Every fact your pages use is filled in" />
          )}
          {data.bracketPages.length > 0 && (
            <Notice tone="warning" title="Some pages still have notes in [square brackets]">
              {data.bracketPages.join(", ")}: these were saved with the first draft&apos;s notes in them, and customers can see those notes. Open{" "}
              <Link href="/admin/content" className="font-semibold underline underline-offset-2">
                Content
              </Link>{" "}
              and replace each note with a fact name from this page, or with your own words.
            </Notice>
          )}
          {data.unknown.length > 0 && (
            <Notice tone="warning" title="A page uses a fact name that doesn't exist">
              {data.unknown.map((u) => `{{${u.key}}} on ${u.usedOn.join(", ")}`).join("; ")}. Its sentence is left off the page. Check the spelling against the names on this screen.
            </Notice>
          )}
        </div>

        {GROUPS.map((g) => (
          <Section key={g} title={g}>
            <div className="grid gap-4 sm:grid-cols-2">
              {FIELDS.filter((x) => x.group === g).map((x) => {
                const hint = (
                  <>
                    {x.hint}
                    <Where item={item(x.key)} />
                  </>
                );
                const common = { label: x.label, optional: true, maxLength: x.max, value: f[x.field], error: fieldError(x.field), hint };
                return x.long ? (
                  <div key={x.field} className="sm:col-span-2">
                    <Textarea {...common} rows={x.field === "aboutUs" ? 5 : 3} onChange={(e) => setF((s) => ({ ...s, [x.field]: e.target.value }))} />
                  </div>
                ) : (
                  <Input key={x.field} {...common} autoComplete="off" onChange={(e) => setF((s) => ({ ...s, [x.field]: e.target.value }))} />
                );
              })}
            </div>
          </Section>
        ))}

        <Section title="Size chart">
          <p className="text-sm text-ink-muted">
            The table under “Find your size” on the Size guide page. A row is shown once its name and every box are filled in; unfinished rows stay hidden. Add rows for other sizes or other kinds of pieces.
          </p>
          <div className="mt-1 text-sm text-ink-muted">
            <Where item={item("size_chart")} />
          </div>

          <h4 className="mb-2 mt-4 text-sm font-semibold">Columns</h4>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {chart.columns.map((name, i) => (
              <li key={i} className="flex items-end gap-1">
                <div className="min-w-0 flex-1">
                  <Input label={`Column ${i + 1}`} value={name} maxLength={30} autoComplete="off" onChange={(e) => setChart((c) => ({ ...c, columns: c.columns.map((n, j) => (j === i ? e.target.value : n)) }))} />
                </div>
                <button
                  type="button"
                  aria-label={`Remove column ${name || i + 1}`}
                  disabled={chart.columns.length <= 1}
                  onClick={() => setChart((c) => ({ ...c, columns: c.columns.filter((_, j) => j !== i), rows: c.rows.map((r) => ({ ...r, values: r.values.filter((_, j) => j !== i) })) }))}
                  className="grid size-12 shrink-0 place-items-center rounded-md hover:bg-raat/5 disabled:opacity-40"
                >
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap items-end gap-3">
            <Button variant="secondary" disabled={chart.columns.length >= MAX_COLUMNS} onClick={() => setChart((c) => ({ ...c, columns: [...c.columns, ""], rows: c.rows.map((r) => ({ ...r, values: [...c.columns.map((_, j) => r.values[j] ?? ""), ""] })) }))}>
              Add a column
            </Button>
            <div className="w-32">
              <Input label="Unit" optional value={chart.unit} maxLength={12} autoComplete="off" onChange={(e) => setChart((c) => ({ ...c, unit: e.target.value }))} />
            </div>
          </div>
          <p className="mt-1.5 text-sm text-ink-muted">The unit is added after each number in the table. Leave it empty to show the boxes exactly as typed.</p>

          <h4 className="mb-2 mt-5 text-sm font-semibold">
            Rows <span className="font-normal text-ink-muted">({shownRows} of {chart.rows.length} shown to customers)</span>
          </h4>
          {chart.rows.length === 0 && <p className="text-sm text-ink-muted">No rows yet. Add one for each size you sell.</p>}
          <ul className="space-y-3">
            {chart.rows.map((r, ri) => {
              const complete = rowComplete(r, chart.columns.length);
              return (
                <li key={ri} className="rounded-md border border-line p-3">
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="w-32">
                      <Input label="Row name" value={r.label} maxLength={30} autoComplete="off" onChange={(e) => setChart((c) => ({ ...c, rows: c.rows.map((x, j) => (j === ri ? { ...x, label: e.target.value } : x)) }))} />
                    </div>
                    <Badge tone={complete ? "success" : "warning"} className="mb-3.5">
                      {complete ? "Shown" : "Hidden until every box is filled"}
                    </Badge>
                    <Button variant="ghost" className="ml-auto min-h-12 text-error" aria-label={`Remove row ${r.label || ri + 1}`} onClick={() => setChart((c) => ({ ...c, rows: c.rows.filter((_, j) => j !== ri) }))}>
                      Remove
                    </Button>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                    {chart.columns.map((name, ci) => (
                      <Input
                        key={ci}
                        label={name || `Column ${ci + 1}`}
                        value={r.values[ci] ?? ""}
                        maxLength={20}
                        inputMode="decimal"
                        autoComplete="off"
                        aria-label={`${r.label || `Row ${ri + 1}`}, ${name || `column ${ci + 1}`}`}
                        onChange={(e) =>
                          setChart((c) => ({
                            ...c,
                            rows: c.rows.map((x, j) => (j === ri ? { ...x, values: c.columns.map((_, k) => (k === ci ? e.target.value : (x.values[k] ?? ""))) } : x)),
                          }))
                        }
                      />
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          <Button variant="secondary" className="mt-3" disabled={chart.rows.length >= MAX_ROWS} onClick={() => setChart((c) => ({ ...c, rows: [...c.rows, { label: "", values: c.columns.map(() => "") }] }))}>
            Add a row
          </Button>
          {(chartError || chartFieldError) && (
            <p role="alert" className="mt-2 text-sm text-error">
              {chartError ?? act.fields[chartFieldError ?? ""]}
            </p>
          )}
        </Section>

        <Section title="Kept in other settings">
          <p className="text-sm text-ink-muted">These are already part of your settings, so they are not asked for twice. The pages use them the same way.</p>
          <ul className="mt-2 divide-y divide-line">
            {elsewhere.map((i) => (
              <li key={i.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
                <div className="min-w-0 flex-1 basis-56 text-sm text-ink-muted">
                  <p className="text-[15px] font-semibold text-ink">{i.label}</p>
                  <Where item={i} />
                </div>
                <Link href={`/admin/settings?tab=${i.tab}`} className="inline-flex min-h-11 items-center font-semibold text-raat underline underline-offset-2">
                  Open {TAB_LABEL[i.tab]}
                </Link>
              </li>
            ))}
          </ul>
        </Section>

        <div className="mt-6 space-y-3">
          {act.error && <Notice tone="error">{Object.keys(act.fields).length ? "Please check the highlighted fields." : act.error}</Notice>}
          <Button type="submit" loading={act.busy === "save"} loadingText="Saving…">
            Save shop facts
          </Button>
          <p className="text-sm text-ink-muted">
            The shop shows a change within about two minutes. To change the wording around a fact, edit the page in{" "}
            <Link href="/admin/content" className="font-semibold underline underline-offset-2">
              Content
            </Link>
            . Before you launch, have your Terms and Privacy pages checked against Pakistani consumer law.
          </p>
        </div>
      </form>
    </Card>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 border-t border-line pt-5">
      <h3 className="mb-3 text-lg">{title}</h3>
      {children}
    </section>
  );
}
