"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { ImageField } from "@/components/admin/ImageField";
import { ProductPicker } from "@/components/admin/Pickers";
import { Sortable } from "@/components/admin/Sortable";
import { Badge, Check, Chips, Confirm, Empty, ListState, PageHeader, Thumb, Toggle } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { rs } from "@/lib/format";
import { toInt, useAction, useLoad } from "@/lib/admin/hooks";
import { imgBody } from "@/lib/admin/types";
import type { Attribute, Category, Img, ProductRow } from "@/lib/admin/types";

interface Rules {
  categoryIds: string[];
  attributes: Record<string, string[]>;
  minPrice: number | null;
  maxPrice: number | null;
  tags: string[];
}

interface Collection {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: Img | null;
  type: "manual" | "rule";
  productIds: string[];
  rules?: Partial<Rules>;
  hidden: boolean;
}

interface Picked {
  id: string;
  title: string;
  image: string;
}

/** Every product (up to 500) so a hand-picked collection can show names and photos. */
function useProductIndex() {
  const [index, setIndex] = useState<Map<string, ProductRow> | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const map = new Map<string, ProductRow>();
      try {
        for (let page = 1; page <= 5; page++) {
          const r = await call<{ products: ProductRow[]; pages: number }>(`/admin/catalog/products?perPage=100&page=${page}`);
          for (const p of r.products) map.set(p.id, p);
          if (page >= r.pages) break;
        }
      } catch {
        /* names fall back to a plain label */
      }
      if (alive) setIndex(map);
    })();
    return () => {
      alive = false;
    };
  }, []);
  return index;
}

export default function CollectionsPage() {
  const toast = useToast();
  const { data, loading, error, reload } = useLoad<{ collections: Collection[] }>("/admin/catalog/collections");
  const [editing, setEditing] = useState<Collection | "new" | null>(null);
  const rows = data?.collections ?? [];

  return (
    <>
      <PageHeader title="Collections" sub="Group pieces by hand, or let a rule gather them for you." actions={<Button onClick={() => setEditing("new")}>Add collection</Button>} />
      <ListState
        loading={loading}
        error={error}
        onRetry={reload}
        hasData={!!data}
        isEmpty={rows.length === 0}
        empty={<Empty action={<Button onClick={() => setEditing("new")}>Add collection</Button>}>Collections such as Eid edit or Under Rs 1,500 will appear here. Add the first one.</Empty>}
      >
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
          {rows.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-3 py-2.5">
              <Thumb src={c.image?.url} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{c.name}</p>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
                  <span className="tnum">{c.type === "manual" ? `${c.productIds.length} chosen by hand` : "By rule"}</span>
                  {c.hidden && <Badge tone="warning">Hidden</Badge>}
                </p>
              </div>
              <Button variant="secondary" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}>
                Edit
              </Button>
            </li>
          ))}
        </ul>
      </ListState>

      {editing && (
        <CollectionForm
          key={editing === "new" ? "new" : editing.id}
          initial={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onDone={(msg) => {
            setEditing(null);
            toast(msg);
            reload();
          }}
        />
      )}
    </>
  );
}

function CollectionForm({ initial, onClose, onDone }: { initial: Collection | null; onClose: () => void; onDone: (message: string) => void }) {
  const isNew = !initial;
  const act = useAction();
  const index = useProductIndex();
  const cats = useLoad<{ categories: Category[] }>("/admin/catalog/categories");
  const attrs = useLoad<{ attributes: Attribute[] }>("/admin/catalog/attributes");

  const [name, setName] = useState(initial?.name ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [image, setImage] = useState<Img | null>(initial?.image ?? null);
  const [hidden, setHidden] = useState(initial?.hidden ?? false);
  const [type, setType] = useState<"manual" | "rule">(initial?.type ?? "manual");
  const [picked, setPicked] = useState<Picked[]>(() => (initial?.productIds ?? []).map((id) => ({ id: String(id), title: "", image: "" })));
  const [ruleCats, setRuleCats] = useState<string[]>(() => (initial?.rules?.categoryIds ?? []).map(String));
  const [ruleAttrs, setRuleAttrs] = useState<Record<string, string[]>>(() => ({ ...(initial?.rules?.attributes ?? {}) }));
  const [minPrice, setMinPrice] = useState(initial?.rules?.minPrice != null ? String(initial.rules.minPrice) : "");
  const [maxPrice, setMaxPrice] = useState(initial?.rules?.maxPrice != null ? String(initial.rules.maxPrice) : "");
  const [tags, setTags] = useState((initial?.rules?.tags ?? []).join(", "));
  const [picking, setPicking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const slugChanged = !isNew && slug.trim() !== initial?.slug;

  function toggleIn(list: string[], v: string) {
    return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
  }

  async function save() {
    setLocalError(null);
    const min = minPrice.trim() ? toInt(minPrice) : null;
    const max = maxPrice.trim() ? toInt(maxPrice) : null;
    if (type === "rule" && ((minPrice.trim() && (min === null || min < 0)) || (maxPrice.trim() && (max === null || max < 0)))) {
      setLocalError("Prices are whole rupees, such as 1500.");
      return;
    }
    await act.run("save", async () => {
      const cleanAttrs: Record<string, string[]> = {};
      for (const [k, v] of Object.entries(ruleAttrs)) if (v.length) cleanAttrs[k] = v;
      const body: Record<string, unknown> = {
        name,
        description,
        image: image ? imgBody(image) : null,
        type,
        hidden,
        productIds: type === "manual" ? picked.map((p) => p.id) : [],
      };
      if (type === "rule") {
        body.rules = {
          categoryIds: ruleCats,
          attributes: cleanAttrs,
          minPrice: min,
          maxPrice: max,
          tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
        };
      }
      if (isNew ? slug.trim() : slugChanged) body.slug = slug.trim();
      if (isNew) await call("/admin/catalog/collections", { method: "POST", body });
      else await call(`/admin/catalog/collections/${initial?.id ?? ""}`, { method: "PUT", body });
      onDone(isNew ? "Collection added" : "Changes saved");
    });
  }

  async function remove() {
    if (!initial) return;
    await act.run("delete", async () => {
      await call(`/admin/catalog/collections/${initial.id}`, { method: "DELETE" });
      onDone("Collection deleted");
    });
  }

  if (confirming && initial) {
    return (
      <Confirm
        open
        onClose={() => {
          act.clear();
          setConfirming(false);
        }}
        onConfirm={() => void remove()}
        title={`Delete ${initial.name}?`}
        confirmLabel="Delete collection"
        loading={act.busy === "delete"}
        error={act.error}
      >
        <p>The collection page goes away. The pieces in it are not touched.</p>
      </Confirm>
    );
  }

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        wide
        title={isNew ? "Add collection" : "Edit collection"}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            {!isNew ? (
              <Button variant="danger" disabled={!!act.busy} onClick={() => { act.clear(); setConfirming(true); }}>
                Delete
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="ghost" disabled={!!act.busy} onClick={onClose}>
                Cancel
              </Button>
              <Button loading={act.busy === "save"} loadingText="Saving…" onClick={() => void save()}>
                {isNew ? "Add collection" : "Save changes"}
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} error={act.fields.name} maxLength={80} required autoComplete="off" />
          <Input
            label="Web address"
            optional={isNew}
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            error={act.fields.slug}
            maxLength={80}
            autoComplete="off"
            hint={isNew ? "Leave empty and we will make one from the name." : slugChanged ? "The old address will redirect to the new one automatically." : `Shown in the shop as /collections/${slug}`}
          />
          <Textarea label="Description" optional rows={3} value={description} onChange={(e) => setDescription(e.target.value)} error={act.fields.description} maxLength={1000} />
          <ImageField label="Photo" folder="categories" value={image} onChange={setImage} />
          <Toggle label="Hide from the shop" checked={hidden} onChange={setHidden} />

          <div>
            <p className="mb-2 text-sm font-semibold">How pieces get in</p>
            <Chips
              label="How pieces get in"
              value={type}
              onChange={setType}
              options={[
                { value: "manual", label: "I choose them" },
                { value: "rule", label: "By rule" },
              ]}
            />
          </div>

          {type === "manual" ? (
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-ink-muted">
                  <span className="tnum">{picked.length}</span> {picked.length === 1 ? "piece" : "pieces"}. Drag to set the order.
                </p>
                <Button variant="secondary" disabled={picked.length >= 500} onClick={() => setPicking(true)}>
                  Add pieces
                </Button>
              </div>
              {picked.length === 0 ? (
                <p className="rounded-md border border-dashed border-line px-4 py-6 text-center text-ink-muted">No pieces yet. Tap Add pieces to choose some.</p>
              ) : (
                <Sortable
                  items={picked}
                  keyOf={(p) => p.id}
                  onReorder={setPicked}
                  label="piece"
                  className="divide-y divide-line rounded-md border border-line"
                  itemClassName="bg-white"
                  render={(p, _i, handle) => {
                    const known = index?.get(p.id);
                    const title = p.title || known?.title || (index ? "A piece that is archived or no longer listed" : "Loading…");
                    return (
                      <div className="flex items-center gap-2 py-1.5 pr-2">
                        {handle}
                        <Thumb src={p.image || known?.image} size={32} />
                        <p className="min-w-0 flex-1 truncate text-[15px]">{title}</p>
                        <Button variant="ghost" aria-label={`Remove ${title}`} onClick={() => setPicked((s) => s.filter((x) => x.id !== p.id))}>
                          Remove
                        </Button>
                      </div>
                    );
                  }}
                />
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <p className="text-sm text-ink-muted">A piece joins when it matches every part you fill in. Leave a part empty to ignore it.</p>
              <fieldset>
                <legend className="text-sm font-semibold">In any of these categories</legend>
                {cats.error ? (
                  <Notice tone="error" className="mt-2">{cats.error}</Notice>
                ) : !cats.data ? (
                  <p className="mt-2 text-sm text-ink-muted">Loading categories…</p>
                ) : cats.data.categories.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-muted">No categories yet.</p>
                ) : (
                  <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
                    {cats.data.categories.map((c) => (
                      <Check key={c.id} label={c.name} checked={ruleCats.includes(c.id)} onChange={() => setRuleCats((s) => toggleIn(s, c.id))} />
                    ))}
                  </div>
                )}
              </fieldset>
              {attrs.error && <Notice tone="error">{attrs.error}</Notice>}
              {(attrs.data?.attributes ?? [])
                .filter((a) => a.options.length > 0)
                .map((a) => (
                  <fieldset key={a.id}>
                    <legend className="text-sm font-semibold">{a.name}</legend>
                    <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
                      {a.options.map((o) => (
                        <Check
                          key={o.id}
                          label={o.name}
                          checked={(ruleAttrs[a.key] ?? []).includes(o.slug)}
                          onChange={() => setRuleAttrs((s) => ({ ...s, [a.key]: toggleIn(s[a.key] ?? [], o.slug) }))}
                        />
                      ))}
                    </div>
                  </fieldset>
                ))}
              <div className="grid grid-cols-2 gap-3">
                <Input label="Price from" optional inputMode="numeric" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} placeholder="0" hint={minPrice.trim() && toInt(minPrice) !== null ? rs(toInt(minPrice)) : undefined} />
                <Input label="Price up to" optional inputMode="numeric" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="1500" hint={maxPrice.trim() && toInt(maxPrice) !== null ? rs(toInt(maxPrice)) : undefined} />
              </div>
              <Input label="Tags" optional value={tags} onChange={(e) => setTags(e.target.value)} hint="Separate tags with commas." autoComplete="off" />
            </div>
          )}

          {(localError || act.error) && <Notice tone="error">{localError ?? act.error}</Notice>}
        </div>
      </Dialog>

      <ProductPicker
        open={picking}
        onClose={() => setPicking(false)}
        title="Add pieces"
        exclude={picked.map((p) => p.id)}
        onPick={(p) => setPicked((s) => (s.some((x) => x.id === p.id) || s.length >= 500 ? s : [...s, { id: p.id, title: p.title, image: p.image }]))}
      />
    </>
  );
}
