"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Input, Notice, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { ProductPicker } from "@/components/admin/Pickers";
import { Badge, Card, Check, Confirm, ErrorState, Loading, Thumb } from "@/components/admin/ui";
import { ApiError, call, errorMessage } from "@/lib/client";
import { cx, pkDate } from "@/lib/format";
import { isoToPkLocal, pkLocalToIso, toInt, useLoad } from "@/lib/admin/hooks";
import { imgBody } from "@/lib/admin/types";
import type { AdminProduct, Attribute, Category, Img } from "@/lib/admin/types";
import { ProductImages } from "./ProductImages";
import { ProductVideo } from "./ProductVideo";
import { VariantsEditor } from "./VariantsEditor";
import { PRODUCT_STATUS_LABEL, PRODUCT_STATUS_TONE, categoryOptions, emptyVariant, variantToDraft } from "./helpers";
import type { VariantDraft } from "./helpers";

type Visibility = "draft" | "published" | "scheduled";

interface Text {
  title: string;
  slug: string;
  description: string;
  department: string;
  material: string;
  plating: string;
  stones: string;
  weight: string;
  size: string;
  boxContents: string;
  care: string;
  sizeGuide: string;
  vendor: string;
  tags: string;
  seoTitle: string;
  seoDescription: string;
}

interface Related {
  id: string;
  title: string;
  image: string;
}

function initialText(p: AdminProduct | null): Text {
  return {
    title: p?.title ?? "",
    slug: p?.slug ?? "",
    description: p?.description ?? "",
    department: p?.department ?? "women",
    material: p?.material ?? "",
    plating: p?.plating ?? "",
    stones: p?.stones ?? "",
    weight: p?.weight ?? "",
    size: p?.size ?? "",
    boxContents: p?.boxContents ?? "",
    care: p?.care ?? "",
    sizeGuide: p?.sizeGuide ?? "",
    vendor: p?.vendor ?? "",
    tags: (p?.tags ?? []).join(", "),
    seoTitle: p?.seoTitle ?? "",
    seoDescription: p?.seoDescription ?? "",
  };
}

const DETAILS: { key: keyof Text; label: string; hint?: string; max: number }[] = [
  { key: "material", label: "Material", hint: "e.g. Brass alloy", max: 200 },
  { key: "plating", label: "Plating", hint: "e.g. Gold plated", max: 100 },
  { key: "stones", label: "Stones", hint: "e.g. Kundan, faux pearls", max: 200 },
  { key: "weight", label: "Weight", hint: "e.g. 18 g a pair", max: 60 },
  { key: "size", label: "Size", hint: "e.g. 6 cm drop", max: 200 },
  { key: "boxContents", label: "In the box", hint: "e.g. One pair of earrings", max: 300 },
];

/** Add or edit a piece. `product` null = a new one. */
export function ProductEditor({ product, onSaved }: { product: AdminProduct | null; onSaved?: (p: AdminProduct) => void }) {
  const router = useRouter();
  const toast = useToast();
  const id = product ? String(product._id) : null;

  const cats = useLoad<{ categories: Category[] }>("/admin/catalog/categories");
  const attrs = useLoad<{ attributes: Attribute[] }>("/admin/catalog/attributes");

  const [text, setText] = useState<Text>(() => initialText(product));
  const [images, setImages] = useState<Img[]>(() => (product?.images ?? []).map((i) => ({ ...i, alt: i.alt ?? "", variantIds: (i.variantIds ?? []).map(String) })));
  const [video, setVideo] = useState<Img | null>(() => (product?.video?.url ? { ...product.video, alt: product.video.alt ?? "", variantIds: [] } : null));
  const [categoryIds, setCategoryIds] = useState<string[]>(() => (product?.categoryIds ?? []).map(String));
  const [attributes, setAttributes] = useState<Record<string, string[]>>(() => product?.attributes ?? {});
  const [variants, setVariants] = useState<VariantDraft[]>(() => (product?.variants.length ? product.variants.map(variantToDraft) : [emptyVariant()]));
  const [related, setRelated] = useState<Related[]>(() => (product?.relatedProductIds ?? []).map((r) => ({ id: String(r), title: "", image: "" })));
  const [visibility, setVisibility] = useState<Visibility>(() => (product && product.status !== "archived" ? product.status : "draft"));
  const [publishAt, setPublishAt] = useState(() => isoToPkLocal(product?.publishAt));
  const [madeToOrder, setMadeToOrder] = useState(() => product?.fulfilment === "made_to_order");
  const [makingDays, setMakingDays] = useState(() => (product?.makingDays ? String(product.makingDays) : ""));
  const [dailyCapacity, setDailyCapacity] = useState(() => (product?.dailyCapacity ? String(product.dailyCapacity) : ""));
  const [acceptsMeasurements, setAcceptsMeasurements] = useState(() => !!product?.acceptsMeasurements);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "archive" | "duplicate" | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const removedKeys = useRef<string[]>([]);
  const removedVideoKeys = useRef<string[]>([]);

  // Names and photos for the related pieces already saved on this product.
  const relatedIds = (product?.relatedProductIds ?? []).map(String).join(",");
  useEffect(() => {
    if (!relatedIds) return;
    let alive = true;
    void Promise.all(
      relatedIds.split(",").map((rid) =>
        call<AdminProduct>(`/admin/catalog/products/${rid}`)
          .then((p) => ({ id: rid, title: p.title, image: p.images[0]?.url ?? "" }))
          .catch(() => ({ id: rid, title: "A piece that no longer exists", image: "" })),
      ),
    ).then((list) => {
      if (alive) setRelated((cur) => cur.map((r) => list.find((l) => l.id === r.id && !r.title) ?? r));
    });
    return () => {
      alive = false;
    };
  }, [relatedIds]);

  const set = (k: keyof Text, v: string) => setText((t) => ({ ...t, [k]: v }));
  const err = (k: string) => errors[k] ?? null;

  function validate(status: Visibility) {
    const e: Record<string, string> = {};
    if (text.title.trim().length < 2) e.title = "Give the piece a name.";
    if (!variants.length) e.variants = "Add at least one variant with a SKU and a price.";
    const seen = new Set<string>();
    variants.forEach((v, i) => {
      const sku = v.sku.trim().toUpperCase();
      if (sku.length < 2) e[`variants.${i}.sku`] = "Every variant needs a SKU.";
      else if (!/^[A-Z0-9_-]+$/.test(sku)) e[`variants.${i}.sku`] = "Letters, numbers, - and _ only.";
      else if (seen.has(sku)) e[`variants.${i}.sku`] = "This SKU is used twice on this piece.";
      seen.add(sku);
      const price = toInt(v.price);
      if (price === null || price < 0) e[`variants.${i}.price`] = "A whole number of rupees, like 1450.";
      if (v.compareAtPrice.trim()) {
        const c = toInt(v.compareAtPrice);
        if (c === null || c < 0) e[`variants.${i}.compareAtPrice`] = "A whole number of rupees.";
        else if (price !== null && c <= price) e[`variants.${i}.compareAtPrice`] = "Must be higher than the price. Leave it empty if it was never charged.";
      }
      for (const f of ["unitCost", "lowStockLevel", "initialStock"] as const) {
        if (v[f].trim()) {
          const n = toInt(v[f]);
          if (n === null || n < 0) e[`variants.${i}.${f}`] = "A whole number, 0 or more.";
        }
      }
    });
    if (madeToOrder) {
      const d = toInt(makingDays);
      if (d === null || d < 1 || d > 120) e.makingDays = "How many days until it is ready to ship: a whole number from 1 to 120.";
      if (dailyCapacity.trim()) {
        const c = toInt(dailyCapacity);
        if (c === null || c < 1 || c > 1000) e.dailyCapacity = "A whole number, 1 or more. Leave it empty for no limit.";
      }
    }
    if (status === "scheduled") {
      const iso = pkLocalToIso(publishAt);
      if (!iso) e.publishAt = "Choose the day and time to publish.";
      else if (new Date(iso).getTime() <= Date.now()) e.publishAt = "Choose a time in the future, or publish now.";
    }
    if (status === "published" && images.length === 0) e.images = "Add at least one photo before publishing.";
    return e;
  }

  function body(status: Visibility) {
    const b: Record<string, unknown> = {
      title: text.title.trim(),
      description: text.description,
      department: text.department.trim() || "women",
      categoryIds,
      attributes: Object.fromEntries(Object.entries(attributes).filter(([k, v]) => /^[a-z0-9_-]{1,40}$/.test(k) && v.length)),
      material: text.material,
      plating: text.plating,
      stones: text.stones,
      weight: text.weight,
      size: text.size,
      boxContents: text.boxContents,
      care: text.care,
      sizeGuide: text.sizeGuide.trim(),
      vendor: text.vendor.trim(),
      tags: text.tags.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 30),
      status,
      publishAt: status === "scheduled" ? pkLocalToIso(publishAt) : null,
      relatedProductIds: related.map((r) => r.id),
      seoTitle: text.seoTitle,
      seoDescription: text.seoDescription,
      images: images.map(imgBody),
      video: video ? imgBody(video) : null,
      fulfilment: madeToOrder ? "made_to_order" : "in_stock",
      makingDays: madeToOrder ? toInt(makingDays) : null,
      dailyCapacity: madeToOrder && dailyCapacity.trim() ? toInt(dailyCapacity) : null,
      acceptsMeasurements,
      variants: variants.map((v) => {
        const out: Record<string, unknown> = {
          sku: v.sku.trim().toUpperCase(),
          options: v.options ?? {},
          price: toInt(v.price) ?? 0,
          compareAtPrice: v.compareAtPrice.trim() ? toInt(v.compareAtPrice) : null,
          unitCost: v.unitCost.trim() ? (toInt(v.unitCost) ?? 0) : 0,
          vendorSku: v.vendorSku.trim(),
        };
        if (v._id) out._id = v._id;
        if (v.label.trim()) out.label = v.label.trim();
        if (v.lowStockLevel.trim()) out.lowStockLevel = toInt(v.lowStockLevel) ?? 0;
        if (!madeToOrder && !v._id && v.initialStock.trim()) out.initialStock = toInt(v.initialStock) ?? 0;
        return out;
      }),
    };
    if (id && text.slug.trim() && text.slug.trim() !== product?.slug) b.slug = text.slug.trim();
    return b;
  }

  async function save(status: Visibility) {
    if (busy) return;
    const e = validate(status);
    setErrors(e);
    setError(null);
    if (Object.keys(e).length) {
      setError("Please check the highlighted fields.");
      return;
    }
    setBusy("save");
    try {
      const saved = id
        ? await call<AdminProduct>(`/admin/catalog/products/${id}`, { method: "PUT", body: body(status) })
        : await call<AdminProduct>("/admin/catalog/products", { method: "POST", body: body(status) });
      // Files of photos taken out of the product: the server keeps any still in use.
      const gone = removedKeys.current.filter((k) => !saved.images.some((i) => i.key === k));
      removedKeys.current = [];
      for (const key of gone) void call("/admin/catalog/uploads/images", { method: "DELETE", body: { key } }).catch(() => undefined);
      const goneVideos = removedVideoKeys.current.filter((k) => saved.video?.key !== k);
      removedVideoKeys.current = [];
      for (const key of goneVideos) void call("/admin/catalog/uploads/video", { method: "DELETE", body: { key } }).catch(() => undefined);
      toast(status === "published" ? "Saved. It is live in the shop." : status === "scheduled" ? "Saved and scheduled" : "Draft saved");
      if (id) onSaved?.(saved);
      else router.replace(`/admin/products/${String(saved._id)}`);
    } catch (ex) {
      if (ex instanceof ApiError) setErrors(ex.fields ?? {});
      setError(errorMessage(ex));
    } finally {
      setBusy(null);
    }
  }

  async function archive() {
    if (!id || busy) return;
    setBusy("archive");
    setError(null);
    try {
      await call(`/admin/catalog/products/${id}`, { method: "PUT", body: { status: "archived" } });
      toast("Archived");
      router.push("/admin/products");
    } catch (ex) {
      setError(errorMessage(ex));
      setBusy(null);
    }
  }

  async function duplicate() {
    if (!id || busy) return;
    setBusy("duplicate");
    setError(null);
    try {
      const copy = await call<AdminProduct>(`/admin/catalog/products/${id}/duplicate`, { method: "POST" });
      toast("Copy made. It is saved as a draft.");
      router.push(`/admin/products/${String(copy._id)}`);
    } catch (ex) {
      setError(errorMessage(ex));
      setBusy(null);
    }
  }

  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    void save(visibility);
  }

  const wasPublished = product?.status === "published";
  const saveLabel = visibility === "published" ? (wasPublished ? "Save changes" : "Publish") : visibility === "scheduled" ? "Save and schedule" : product?.status === "archived" ? "Restore as draft" : "Save draft";
  const catList = categoryOptions(cats.data?.categories ?? []);
  const attrList = attrs.data?.attributes ?? [];
  const variantErrorCount = Object.keys(errors).filter((k) => k.startsWith("variants")).length;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {product && (
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={PRODUCT_STATUS_TONE[product.status]}>{PRODUCT_STATUS_LABEL[product.status]}</Badge>
          {product.isDemo && <Badge tone="warning">Demo</Badge>}
          {product.status === "scheduled" && product.publishAt && <span className="text-sm text-ink-muted">Goes live {pkDate(product.publishAt, true)}</span>}
          <span className="ml-auto flex flex-wrap gap-2">
            <ButtonLink href={`/admin/products/${id}/preview`} variant="secondary">
              Preview
            </ButtonLink>
            <Button variant="secondary" loading={busy === "duplicate"} disabled={!!busy} onClick={() => void duplicate()}>
              Duplicate
            </Button>
          </span>
        </div>
      )}

      {product?.status === "archived" && (
        <Notice tone="warning" title="This piece is archived">
          It is hidden from the shop. Save it as a draft to bring it back.
        </Notice>
      )}

      <Card title="The piece">
        <div className="space-y-4">
          <Input label="Name" value={text.title} onChange={(e) => set("title", e.target.value)} error={err("title")} maxLength={140} required />
          {id && (
            <Input
              label="Web address"
              value={text.slug}
              onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))}
              error={err("slug")}
              maxLength={90}
              hint={`The page lives at /product/${text.slug || "…"}. If you change it, the old address redirects automatically.`}
            />
          )}
          <Textarea label="Description" optional rows={5} value={text.description} onChange={(e) => set("description", e.target.value)} error={err("description")} maxLength={5000} hint="A few warm lines: what it is, when to wear it." />
          <Input label="Department" value={text.department} onChange={(e) => set("department", e.target.value.toLowerCase())} error={err("department")} maxLength={40} hint="Usually women. A new word here starts a new department, like men." />
        </div>
      </Card>

      <Card title="Photos">
        <ProductImages
          images={images}
          setImages={(fn) => setImages(fn)}
          variants={variants.filter((v) => v._id).map((v) => ({ _id: String(v._id), name: v.label || v.sku }))}
          onRemovedKey={(key) => {
            removedKeys.current.push(key);
          }}
          hasUnsavedVariants={variants.some((v) => !v._id)}
        />
        {err("images") && (
          <p role="alert" className="mt-3 text-sm text-error">
            {err("images")}
          </p>
        )}
      </Card>

      <Card title="Video">
        <ProductVideo
          video={video}
          setVideo={setVideo}
          poster={images[0]?.url}
          onRemovedKey={(key) => {
            removedVideoKeys.current.push(key);
          }}
        />
        {err("video") && (
          <p role="alert" className="mt-3 text-sm text-error">
            {err("video")}
          </p>
        )}
      </Card>

      <Card title="Stock or made to order">
        <fieldset>
          <legend className="sr-only">How this piece is sold</legend>
          <div className="space-y-1">
            {(
              [
                { on: false, label: "In stock", hint: "You count the pieces you have. It shows as sold out when they run out." },
                { on: true, label: "Made to order", hint: "You make it after the order comes in. It never shows as sold out, and stock isn't counted." },
              ] as { on: boolean; label: string; hint: string }[]
            ).map((o) => (
              <label key={o.label} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-md px-1 py-2">
                <input type="radio" name="fulfilment" checked={madeToOrder === o.on} onChange={() => setMadeToOrder(o.on)} className="mt-1 size-5 shrink-0 accent-raat" />
                <span>
                  <span className="block font-semibold">{o.label}</span>
                  <span className="block text-sm text-ink-muted">{o.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {madeToOrder && (
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Input label="Making time (days)" inputMode="numeric" className="tnum" value={makingDays} onChange={(e) => setMakingDays(e.target.value)} error={err("makingDays")} hint={'Shoppers see "Ready to ship in this many days".'} />
            <Input label="Most you can make in a day" optional inputMode="numeric" className="tnum" value={dailyCapacity} onChange={(e) => setDailyCapacity(e.target.value)} error={err("dailyCapacity")} hint="When a day's orders reach this number, the shop asks people to order tomorrow. Empty = no limit." />
          </div>
        )}
        <div className="mt-4 border-t border-line pt-3">
          <Check label="Let customers send their measurements" checked={acceptsMeasurements} onChange={setAcceptsMeasurements} />
          <p className="text-sm text-ink-muted">
            Works with the size option &quot;Custom fit&quot;: add a variant with that size. In the shop it is shown as &quot;Send my measurements&quot; and asks for ten widths in millimetres (left hand thumb to little finger, then right hand). You see them on the order, the packing slip and your email.
          </p>
        </div>
      </Card>

      <Card title="Variants and prices">
        <VariantsEditor variants={variants} setVariants={(fn) => setVariants(fn)} errors={errors} attributes={attrList} madeToOrder={madeToOrder} />
      </Card>

      <Card title="Categories">
        {cats.error && !cats.data ? (
          <ErrorState message={cats.error} onRetry={cats.reload} />
        ) : !cats.data ? (
          <Loading rows={2} />
        ) : catList.length === 0 ? (
          <p className="text-ink-muted">
            No categories yet.{" "}
            <a href="/admin/categories" target="_blank" rel="noopener noreferrer" className="font-semibold text-raat underline underline-offset-4">
              Add one
            </a>{" "}
            then come back and{" "}
            <button type="button" onClick={cats.reload} className="min-h-11 font-semibold text-raat underline underline-offset-4">
              refresh this list
            </button>
            .
          </p>
        ) : (
          <div className="grid gap-x-6 sm:grid-cols-2">
            {catList.map((c) => (
              <Check
                key={c.id}
                label={c.label}
                checked={categoryIds.includes(c.id)}
                onChange={(on) => setCategoryIds((l) => (on ? [...l, c.id] : l.filter((x) => x !== c.id)))}
              />
            ))}
          </div>
        )}
        {err("categoryIds") && <p role="alert" className="mt-2 text-sm text-error">{err("categoryIds")}</p>}
      </Card>

      <Card title="Occasions, colours and other options">
        {attrs.error && !attrs.data ? (
          <ErrorState message={attrs.error} onRetry={attrs.reload} />
        ) : !attrs.data ? (
          <Loading rows={2} />
        ) : attrList.length === 0 ? (
          <p className="text-ink-muted">No options yet. Add occasions, colours and platings under Options, and they will appear here.</p>
        ) : (
          <div className="space-y-5">
            <p className="text-sm text-ink-muted">These help shoppers filter. Tick everything that fits this piece.</p>
            {attrList.map((a) => {
              const opts = a.options.filter((o) => !o.hidden || (attributes[a.key] ?? []).includes(o.slug));
              if (!opts.length) return null;
              return (
                <fieldset key={a.id}>
                  <legend className="mb-1 text-sm font-semibold">{a.name}</legend>
                  <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
                    {opts.map((o) => (
                      <Check
                        key={o.id}
                        label={
                          <span className="flex items-center gap-2">
                            {o.swatch && <span aria-hidden="true" className="inline-block size-4 shrink-0 rounded-full border border-line" style={{ backgroundColor: o.swatch }} />}
                            {o.name}
                          </span>
                        }
                        checked={(attributes[a.key] ?? []).includes(o.slug)}
                        onChange={(on) => setAttributes((m) => ({ ...m, [a.key]: on ? [...(m[a.key] ?? []), o.slug] : (m[a.key] ?? []).filter((s) => s !== o.slug) }))}
                      />
                    ))}
                  </div>
                </fieldset>
              );
            })}
          </div>
        )}
      </Card>

      <Card title="Details">
        <div className="grid gap-4 sm:grid-cols-2">
          {DETAILS.map((d) => (
            <Input key={d.key} label={d.label} optional value={text[d.key]} onChange={(e) => set(d.key, e.target.value)} error={err(d.key)} maxLength={d.max} hint={d.hint} />
          ))}
          <div className="sm:col-span-2">
            <Textarea label="Care" optional rows={3} value={text.care} onChange={(e) => set("care", e.target.value)} error={err("care")} maxLength={1000} hint="e.g. Keep away from perfume and water. Store in the pouch." />
          </div>
          <Input label="Size guide page" optional value={text.sizeGuide} onChange={(e) => set("sizeGuide", e.target.value)} error={err("sizeGuide")} maxLength={60} hint="The page address, e.g. size-guide. Leave empty for no guide." />
        </div>
      </Card>

      <Card title="Vendor and tags">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Vendor" optional value={text.vendor} onChange={(e) => set("vendor", e.target.value)} error={err("vendor")} maxLength={100} hint="Who you buy this from. Only you see it." />
          <Input label="Tags" optional value={text.tags} onChange={(e) => set("tags", e.target.value)} error={err("tags")} hint="Separate with commas, e.g. bridal, kundan. Collections can use them." />
        </div>
      </Card>

      <Card
        title="Complete the look"
        actions={
          <Button variant="secondary" disabled={related.length >= 8} onClick={() => setPickOpen(true)}>
            Add a piece
          </Button>
        }
      >
        {related.length === 0 ? (
          <p className="text-ink-muted">Pieces you add here are suggested next to this one. Up to 8.</p>
        ) : (
          <ul className="divide-y divide-line">
            {related.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2">
                <Thumb src={r.image} size={40} />
                <p className={cx("min-w-0 flex-1 truncate font-semibold", !r.title && "text-ink-muted")}>{r.title || "Loading…"}</p>
                <Button variant="ghost" onClick={() => setRelated((l) => l.filter((x) => x.id !== r.id))} aria-label={`Remove ${r.title || "this piece"}`}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
        {err("relatedProductIds") && <p role="alert" className="mt-2 text-sm text-error">{err("relatedProductIds")}</p>}
      </Card>

      <Card title="Search engines">
        <div className="space-y-4">
          <Input label="Search title" optional value={text.seoTitle} onChange={(e) => set("seoTitle", e.target.value)} error={err("seoTitle")} maxLength={70} hint={`${text.seoTitle.length} of 70. Leave empty to use the name.`} />
          <Textarea label="Search description" optional rows={2} value={text.seoDescription} onChange={(e) => set("seoDescription", e.target.value)} error={err("seoDescription")} maxLength={170} hint={`${text.seoDescription.length} of 170. One sentence shown under the title in Google.`} />
        </div>
      </Card>

      <Card title="Visibility">
        <fieldset>
          <legend className="sr-only">Who can see this piece</legend>
          <div className="space-y-1">
            {(
              [
                { v: "draft", label: "Draft", hint: "Only you can see it." },
                { v: "published", label: "Published", hint: "Live in the shop." },
                { v: "scheduled", label: "Scheduled", hint: "Goes live by itself at the time you choose." },
              ] as { v: Visibility; label: string; hint: string }[]
            ).map((o) => (
              <label key={o.v} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-md px-1 py-2">
                <input type="radio" name="visibility" value={o.v} checked={visibility === o.v} onChange={() => setVisibility(o.v)} className="mt-1 size-5 shrink-0 accent-raat" />
                <span>
                  <span className="block font-semibold">{o.label}</span>
                  <span className="block text-sm text-ink-muted">{o.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {visibility === "scheduled" && (
          <div className="mt-3 max-w-xs">
            <Input label="Publish on (Pakistan time)" type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} error={err("publishAt")} />
          </div>
        )}
        {id && product?.status !== "archived" && (
          <div className="mt-5 border-t border-line pt-4">
            <Button variant="danger" disabled={!!busy} onClick={() => setArchiveOpen(true)}>
              Archive this piece
            </Button>
            <p className="mt-1.5 text-sm text-ink-muted">Takes it out of the shop and your lists. Past orders keep their record.</p>
          </div>
        )}
      </Card>

      <div className="no-print sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 -mx-4 border-t border-line bg-white px-4 py-3 shadow-[0_-6px_20px_rgba(20,33,58,0.08)] lg:bottom-0 lg:mx-0 lg:rounded-lg lg:border">
        {error && (
          <Notice tone="error" className="mb-3">
            {error}
            {variantErrorCount > 0 && " Look at the variants too."}
          </Notice>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {visibility !== "draft" && !wasPublished && (
            <Button variant="secondary" disabled={!!busy} onClick={() => void save("draft")}>
              Save as draft
            </Button>
          )}
          <Button type="submit" loading={busy === "save"} loadingText="Saving…" disabled={!!busy && busy !== "save"}>
            {saveLabel}
          </Button>
        </div>
      </div>

      <ProductPicker
        open={pickOpen}
        onClose={() => setPickOpen(false)}
        title="Add to Complete the look"
        exclude={[...(id ? [id] : []), ...related.map((r) => r.id)]}
        onPick={(p) => {
          setRelated((l) => (l.length >= 8 || l.some((x) => x.id === p.id) ? l : [...l, { id: p.id, title: p.title, image: p.image }]));
          if (related.length >= 7) setPickOpen(false);
        }}
      />

      <Confirm open={archiveOpen} onClose={() => setArchiveOpen(false)} onConfirm={() => void archive()} title={`Archive ${product?.title ?? "this piece"}?`} confirmLabel="Archive" loading={busy === "archive"} error={archiveOpen ? error : null}>
        <p>It leaves the shop straight away. You can find it again under Products by choosing Archived, and restore it as a draft.</p>
      </Confirm>
    </form>
  );
}
