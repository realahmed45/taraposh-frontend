"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice, Select, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { ImageField } from "@/components/admin/ImageField";
import { Sortable } from "@/components/admin/Sortable";
import { Badge, Empty, ListState, PageHeader, Thumb, Toggle } from "@/components/admin/ui";
import { ApiError, call, errorMessage } from "@/lib/client";
import { useAction, useLoad } from "@/lib/admin/hooks";
import { imgBody } from "@/lib/admin/types";
import type { Category, Img } from "@/lib/admin/types";

interface Draft {
  id: string | null;
  name: string;
  slug: string;
  parentId: string;
  hidden: boolean;
  description: string;
  image: Img | null;
}

const parentOf = (c: Category) => (c.parentId ? String(c.parentId) : "");

function sortSiblings(list: Category[]) {
  return list.slice().sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

/** Ids of a category and everything nested inside it. */
function withDescendants(all: Category[], id: string): Set<string> {
  const out = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of all) {
      if (!out.has(c.id) && out.has(parentOf(c))) {
        out.add(c.id);
        grew = true;
      }
    }
  }
  return out;
}

export default function CategoriesPage() {
  const toast = useToast();
  const { data, loading, error, reload, setData } = useLoad<{ categories: Category[] }>("/admin/catalog/categories");
  const [draft, setDraft] = useState<Draft | null>(null);
  const all = data?.categories ?? [];

  function blank(parentId = ""): Draft {
    return { id: null, name: "", slug: "", parentId, hidden: false, description: "", image: null };
  }

  function edit(c: Category) {
    setDraft({ id: c.id, name: c.name, slug: c.slug, parentId: parentOf(c), hidden: c.hidden, description: c.description ?? "", image: c.image ?? null });
  }

  function reorderLocal(next: Category[]) {
    const pos = new Map(next.map((c, i) => [c.id, i]));
    setData((d) => ({ categories: d.categories.map((c) => (pos.has(c.id) ? { ...c, order: pos.get(c.id) ?? c.order } : c)) }));
  }

  async function saveOrder(next: Category[]) {
    try {
      await call("/admin/catalog/categories/reorder", { method: "POST", body: { ids: next.map((c) => c.id) } });
      toast("Order saved");
    } catch (e) {
      toast(errorMessage(e), "error");
      reload();
    }
  }

  function renderBranch(parentId: string, depth: number): ReactNode {
    const siblings = sortSiblings(all.filter((c) => parentOf(c) === parentId));
    if (!siblings.length) return null;
    return (
      <Sortable
        items={siblings}
        keyOf={(c) => c.id}
        onReorder={reorderLocal}
        onDrop={(next) => void saveOrder(next)}
        label="category"
        className={depth ? "ml-4 border-l border-line pl-2 sm:ml-8" : "divide-y divide-line"}
        itemClassName="bg-white"
        render={(c, _i, handle) => (
          <>
            <div className="flex items-center gap-2 py-2 pr-2">
              {handle}
              <Thumb src={c.image?.url} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{c.name}</p>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
                  <span className="tnum">
                    {c.productCount} {c.productCount === 1 ? "piece" : "pieces"}
                  </span>
                  {c.hidden && <Badge tone="warning">Hidden</Badge>}
                </p>
              </div>
              <Button variant="secondary" onClick={() => edit(c)} aria-label={`Edit ${c.name}`}>
                Edit
              </Button>
            </div>
            {renderBranch(c.id, depth + 1)}
          </>
        )}
      />
    );
  }

  return (
    <>
      <PageHeader
        title="Categories"
        sub="Drag to change the order. Hidden categories stay out of the shop."
        actions={<Button onClick={() => setDraft(blank())}>Add category</Button>}
      />
      <ListState
        loading={loading}
        error={error}
        onRetry={reload}
        hasData={!!data}
        isEmpty={all.length === 0}
        empty={<Empty action={<Button onClick={() => setDraft(blank())}>Add category</Button>}>Your categories will appear here. Add the first one, such as Earrings.</Empty>}
      >
        <div className="overflow-hidden rounded-lg border border-line bg-white">{renderBranch("", 0)}</div>
      </ListState>

      {draft && (
        <CategoryForm
          key={draft.id ?? "new"}
          initial={draft}
          all={all}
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

function CategoryForm({ initial, all, onClose, onDone }: { initial: Draft; all: Category[]; onClose: () => void; onDone: (message: string) => void }) {
  const [d, setD] = useState<Draft>(initial);
  const [step, setStep] = useState<"edit" | "confirm" | "move">("edit");
  const [moveTo, setMoveTo] = useState("");
  const [moveCount, setMoveCount] = useState(0);
  const act = useAction();
  const isNew = d.id === null;
  const blocked = d.id ? withDescendants(all, d.id) : new Set<string>();
  const parents = sortSiblings(all.filter((c) => !blocked.has(c.id)));
  const targets = sortSiblings(all.filter((c) => c.id !== d.id));
  const slugChanged = !isNew && d.slug.trim() !== initial.slug;

  async function save() {
    await act.run("save", async () => {
      const body: Record<string, unknown> = {
        name: d.name,
        parentId: d.parentId || null,
        hidden: d.hidden,
        description: d.description,
        image: d.image ? imgBody(d.image) : null,
      };
      if (isNew ? d.slug.trim() : slugChanged) body.slug = d.slug.trim();
      if (isNew) await call("/admin/catalog/categories", { method: "POST", body });
      else await call(`/admin/catalog/categories/${d.id}`, { method: "PUT", body });
      onDone(isNew ? "Category added" : "Changes saved");
    });
  }

  async function remove() {
    act.clear();
    await act.run("delete", async () => {
      try {
        await call(`/admin/catalog/categories/${d.id}`, { method: "DELETE" });
        onDone("Category deleted");
      } catch (e) {
        if (e instanceof ApiError && e.code === "category_has_products") {
          const count = (e.details as { count?: number } | null)?.count ?? 0;
          setMoveCount(count);
          setStep("move");
          return;
        }
        throw e;
      }
    });
  }

  async function moveThenDelete() {
    await act.run("move", async () => {
      await call(`/admin/catalog/categories/${d.id}/move-products`, { method: "POST", body: { toCategoryId: moveTo } });
      await call(`/admin/catalog/categories/${d.id}`, { method: "DELETE" });
      onDone("Pieces moved and category deleted");
    });
  }

  if (step === "confirm") {
    return (
      <Dialog
        open
        onClose={onClose}
        title={`Delete ${initial.name}?`}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" disabled={!!act.busy} onClick={() => { act.clear(); setStep("edit"); }}>
              Keep it
            </Button>
            <Button variant="danger" loading={act.busy === "delete"} onClick={() => void remove()}>
              Delete category
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-[15px]">
          <p>The category will be removed from the shop. This can&apos;t be undone.</p>
          <p className="text-ink-muted">If it still has pieces, we will ask where to move them first.</p>
          {act.error && <Notice tone="error">{act.error}</Notice>}
        </div>
      </Dialog>
    );
  }

  if (step === "move") {
    return (
      <Dialog
        open
        onClose={onClose}
        title="Move the pieces first"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" disabled={!!act.busy} onClick={() => { act.clear(); setStep("edit"); }}>
              Keep the category
            </Button>
            <Button variant="danger" disabled={!moveTo} loading={act.busy === "move"} loadingText="Moving…" onClick={() => void moveThenDelete()}>
              Move pieces and delete
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-[15px]">
          <p>
            {initial.name} has <span className="tnum font-semibold">{moveCount}</span> {moveCount === 1 ? "piece" : "pieces"}. A category with pieces can&apos;t be deleted, so choose where they should go.
          </p>
          {targets.length === 0 ? (
            <Notice tone="warning">There is no other category yet. Add one first, then come back.</Notice>
          ) : (
            <Select label="Move the pieces to" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
              <option value="">Choose a category</option>
              {targets.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
          {act.error && <Notice tone="error">{act.error}</Notice>}
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={isNew ? "Add category" : "Edit category"}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!isNew ? (
            <Button variant="danger" disabled={!!act.busy} onClick={() => { act.clear(); setStep("confirm"); }}>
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
              {isNew ? "Add category" : "Save changes"}
            </Button>
          </div>
        </div>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Input label="Name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} error={act.fields.name} maxLength={60} required autoComplete="off" />
        <Input
          label="Web address"
          optional={isNew}
          value={d.slug}
          onChange={(e) => setD({ ...d, slug: e.target.value })}
          error={act.fields.slug}
          maxLength={80}
          autoComplete="off"
          hint={isNew ? "Leave empty and we will make one from the name." : slugChanged ? "The old address will redirect to the new one automatically." : `Shown in the shop as /c/${d.slug}`}
        />
        <Select label="Inside" value={d.parentId} onChange={(e) => setD({ ...d, parentId: e.target.value })} error={act.fields.parentId} hint="Choose a category to nest this one inside it.">
          <option value="">Top level</option>
          {parents.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Textarea label="Description" optional rows={3} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} error={act.fields.description} maxLength={1000} />
        <ImageField label="Photo" folder="categories" value={d.image} onChange={(image) => setD({ ...d, image })} hint="Shown on the home page and at the top of the category." />
        <Toggle label="Hide from the shop" hint="Pieces stay in the category. Customers just don't see it." checked={d.hidden} onChange={(hidden) => setD({ ...d, hidden })} />
        {act.error && <Notice tone="error">{act.error}</Notice>}
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
          Save
        </button>
      </form>
    </Dialog>
  );
}
