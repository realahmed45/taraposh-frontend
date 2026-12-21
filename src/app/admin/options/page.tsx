"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { ImageField } from "@/components/admin/ImageField";
import { Sortable } from "@/components/admin/Sortable";
import { Badge, Card, Check, Confirm, Empty, ListState, PageHeader, Toggle } from "@/components/admin/ui";
import { call, errorMessage } from "@/lib/client";
import { useAction, useLoad } from "@/lib/admin/hooks";
import { imgBody } from "@/lib/admin/types";
import type { AttrOption, Attribute, Img } from "@/lib/admin/types";

interface AttrDraft {
  id: string | null;
  name: string;
  filterable: boolean;
  variantAxis: boolean;
}

interface OptionDraft {
  id: string | null;
  attribute: string;
  attributeName: string;
  name: string;
  swatch: string;
  hidden: boolean;
  image: Img | null;
}

const byOrder = (a: AttrOption, b: AttrOption) => a.order - b.order || a.name.localeCompare(b.name);

export default function OptionsPage() {
  const toast = useToast();
  const { data, loading, error, reload, setData } = useLoad<{ attributes: Attribute[] }>("/admin/catalog/attributes");
  const [attrDraft, setAttrDraft] = useState<AttrDraft | null>(null);
  const [optDraft, setOptDraft] = useState<OptionDraft | null>(null);
  const attributes = data?.attributes ?? [];

  function reorderLocal(key: string, next: AttrOption[]) {
    setData((d) => ({ attributes: d.attributes.map((a) => (a.key === key ? { ...a, options: next.map((o, i) => ({ ...o, order: i })) } : a)) }));
  }

  async function saveOrder(next: AttrOption[]) {
    try {
      await Promise.all(next.map((o, i) => call(`/admin/catalog/options/${o.id}`, { method: "PUT", body: { order: i } })));
      toast("Order saved");
    } catch (e) {
      toast(errorMessage(e), "error");
      reload();
    }
  }

  const newAttr = () => setAttrDraft({ id: null, name: "", filterable: true, variantAxis: false });

  return (
    <>
      <PageHeader
        title="Options"
        sub="Occasions, colours, platings, sizes and anything else you describe a piece by."
        actions={<Button onClick={newAttr}>Add attribute</Button>}
      />
      <ListState
        loading={loading}
        error={error}
        onRetry={reload}
        hasData={!!data}
        isEmpty={attributes.length === 0}
        empty={<Empty action={<Button onClick={newAttr}>Add attribute</Button>}>Attributes such as Occasion and Colour will appear here. Add the first one.</Empty>}
      >
        <div className="space-y-5">
          {attributes.map((a) => {
            const options = a.options.slice().sort(byOrder);
            return (
              <Card
                key={a.id}
                pad={false}
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    {a.name}
                    {a.filterable && <Badge>Filter</Badge>}
                    {a.variantAxis && <Badge tone="night">Makes variants</Badge>}
                  </span>
                }
                actions={
                  <>
                    <Button variant="ghost" onClick={() => setAttrDraft({ id: a.id, name: a.name, filterable: a.filterable, variantAxis: a.variantAxis })} aria-label={`Edit ${a.name}`}>
                      Edit
                    </Button>
                    <Button variant="secondary" onClick={() => setOptDraft({ id: null, attribute: a.key, attributeName: a.name, name: "", swatch: "", hidden: false, image: null })}>
                      Add option
                    </Button>
                  </>
                }
              >
                {options.length === 0 ? (
                  <p className="px-4 py-6 text-center text-ink-muted">No options yet. Add the first one for {a.name}.</p>
                ) : (
                  <Sortable
                    items={options}
                    keyOf={(o) => o.id}
                    onReorder={(next) => reorderLocal(a.key, next)}
                    onDrop={(next) => void saveOrder(next)}
                    label="option"
                    className="divide-y divide-line"
                    itemClassName="bg-white"
                    render={(o, _i, handle) => (
                      <div className="flex items-center gap-2 py-1.5 pr-3">
                        {handle}
                        {o.swatch ? (
                          <span aria-hidden="true" className="size-7 shrink-0 rounded-full border border-line" style={{ backgroundColor: o.swatch }} />
                        ) : o.image ? (
                          // eslint-disable-next-line @next/next/no-img-element -- straight from storage
                          <img src={o.image.url} alt="" className="size-7 shrink-0 rounded-full border border-line object-cover" />
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{o.name}</p>
                          {o.hidden && <Badge tone="warning">Hidden</Badge>}
                        </div>
                        <Button
                          variant="secondary"
                          aria-label={`Edit ${o.name}`}
                          onClick={() => setOptDraft({ id: o.id, attribute: a.key, attributeName: a.name, name: o.name, swatch: o.swatch ?? "", hidden: o.hidden, image: o.image ?? null })}
                        >
                          Edit
                        </Button>
                      </div>
                    )}
                  />
                )}
              </Card>
            );
          })}
        </div>
      </ListState>

      {attrDraft && (
        <AttributeForm
          key={attrDraft.id ?? "new"}
          initial={attrDraft}
          onClose={() => setAttrDraft(null)}
          onDone={(msg) => {
            setAttrDraft(null);
            toast(msg);
            reload();
          }}
        />
      )}
      {optDraft && (
        <OptionForm
          key={optDraft.id ?? `new-${optDraft.attribute}`}
          initial={optDraft}
          onClose={() => setOptDraft(null)}
          onDone={(msg) => {
            setOptDraft(null);
            toast(msg);
            reload();
          }}
        />
      )}
    </>
  );
}

function AttributeForm({ initial, onClose, onDone }: { initial: AttrDraft; onClose: () => void; onDone: (message: string) => void }) {
  const [d, setD] = useState(initial);
  const act = useAction();
  const isNew = d.id === null;

  async function save() {
    await act.run("save", async () => {
      const body = { name: d.name, filterable: d.filterable, variantAxis: d.variantAxis };
      if (isNew) await call("/admin/catalog/attributes", { method: "POST", body });
      else await call(`/admin/catalog/attributes/${d.id}`, { method: "PUT", body });
      onDone(isNew ? "Attribute added" : "Changes saved");
    });
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={isNew ? "Add attribute" : "Edit attribute"}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" disabled={!!act.busy} onClick={onClose}>
            Cancel
          </Button>
          <Button loading={act.busy === "save"} loadingText="Saving…" onClick={() => void save()}>
            {isNew ? "Add attribute" : "Save changes"}
          </Button>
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
        <Input label="Name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} error={act.fields.name} maxLength={40} required autoComplete="off" placeholder="e.g. Stone" />
        <Toggle label="Show as a filter" hint="Customers can narrow a list by this." checked={d.filterable} onChange={(filterable) => setD({ ...d, filterable })} />
        <Toggle label="Use to make variants" hint="For things a customer chooses, such as colour or ring size." checked={d.variantAxis} onChange={(variantAxis) => setD({ ...d, variantAxis })} />
        {act.error && <Notice tone="error">{act.error}</Notice>}
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
          Save
        </button>
      </form>
    </Dialog>
  );
}

function OptionForm({ initial, onClose, onDone }: { initial: OptionDraft; onClose: () => void; onDone: (message: string) => void }) {
  const [d, setD] = useState(initial);
  const [confirming, setConfirming] = useState(false);
  const act = useAction();
  const isNew = d.id === null;

  async function save() {
    await act.run("save", async () => {
      const image = d.image ? imgBody(d.image) : null;
      if (isNew) await call("/admin/catalog/options", { method: "POST", body: { attribute: d.attribute, name: d.name, swatch: d.swatch, image } });
      else await call(`/admin/catalog/options/${d.id}`, { method: "PUT", body: { name: d.name, swatch: d.swatch, hidden: d.hidden, image } });
      onDone(isNew ? "Option added" : "Changes saved");
    });
  }

  async function remove() {
    await act.run("delete", async () => {
      await call(`/admin/catalog/options/${d.id}`, { method: "DELETE" });
      onDone("Option deleted");
    });
  }

  if (confirming) {
    return (
      <Confirm
        open
        onClose={() => {
          act.clear();
          setConfirming(false);
        }}
        onConfirm={() => void remove()}
        title={`Delete ${initial.name}?`}
        confirmLabel="Delete option"
        loading={act.busy === "delete"}
        error={act.error}
      >
        <p>This removes the option for good. If any piece still uses it, we will tell you, and you can hide it instead.</p>
      </Confirm>
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={isNew ? `Add to ${d.attributeName}` : "Edit option"}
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
              {isNew ? "Add option" : "Save changes"}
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
        <div>
          <Check label="Has a colour swatch" checked={!!d.swatch} onChange={(on) => setD({ ...d, swatch: on ? "#C8963E".toUpperCase() : "" })} />
          {d.swatch && (
            <label className="mt-1 flex min-h-11 items-center gap-3 text-sm font-semibold">
              <span>Colour</span>
              <input type="color" value={d.swatch} onChange={(e) => setD({ ...d, swatch: e.target.value })} className="h-11 w-16 cursor-pointer rounded-md border border-line bg-white p-1" />
              <span className="tnum font-normal text-ink-muted">{d.swatch}</span>
            </label>
          )}
          {act.fields.swatch && (
            <p role="alert" className="mt-1.5 text-sm text-error">
              {act.fields.swatch}
            </p>
          )}
        </div>
        <ImageField label="Picture" folder="options" value={d.image} onChange={(image) => setD({ ...d, image })} aspect="aspect-square" hint="Optional. Useful when a colour swatch is not enough." />
        {!isNew && <Toggle label="Hide from the shop" hint="Pieces keep the option. Customers just don't see it as a choice." checked={d.hidden} onChange={(hidden) => setD({ ...d, hidden })} />}
        {act.error && <Notice tone="error">{act.error}</Notice>}
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
          Save
        </button>
      </form>
    </Dialog>
  );
}
