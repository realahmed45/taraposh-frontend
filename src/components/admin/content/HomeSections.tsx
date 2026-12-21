"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Notice, Select } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Sortable } from "@/components/admin/Sortable";
import { Card, Confirm, Empty, Toggle } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { newId } from "@/lib/format";
import { toInt, useAction, useLoad } from "@/lib/admin/hooks";
import { HOME_SECTION_LABEL } from "@/lib/admin/labels";
import type { Settings } from "@/lib/admin/types";

interface Row {
  uid: string;
  type: string;
  enabled: boolean;
  title: string;
  subtitle: string;
  maxPrice: string;
  collectionSlug: string;
  config: Record<string, unknown>;
}

interface CollectionLite {
  id: string;
  name: string;
  slug: string;
}

const TYPES = Object.keys(HOME_SECTION_LABEL);

function toRow(s: Settings["homeSections"][number]): Row {
  const config = s.config ?? {};
  return {
    uid: newId(8),
    type: s.type,
    enabled: s.enabled !== false,
    title: s.title ?? "",
    subtitle: s.subtitle ?? "",
    maxPrice: typeof config.maxPrice === "number" ? String(config.maxPrice) : "",
    collectionSlug: typeof config.collectionSlug === "string" ? config.collectionSlug : "",
    config,
  };
}

/** Home page sections: turn on or off, reorder, retitle, add and remove. */
export function HomeSections({ settings, onSaved }: { settings: Settings; onSaved: (s: Settings) => void }) {
  const toast = useToast();
  const act = useAction();
  const [rows, setRows] = useState<Row[]>(() => (settings.homeSections ?? []).map(toRow));
  const [addType, setAddType] = useState(TYPES[0] ?? "");
  const [removeUid, setRemoveUid] = useState<string | null>(null);
  const [local, setLocal] = useState<Record<string, string>>({});
  const collections = useLoad<{ collections: CollectionLite[] }>("/admin/catalog/collections");
  const cols = collections.data?.collections ?? [];

  const patch = (uid: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.uid === uid ? { ...r, ...p } : r)));

  async function save() {
    const errs: Record<string, string> = {};
    const body = rows.map((r) => {
      const config: Record<string, unknown> = { ...r.config };
      if (r.type === "price_collection") {
        const n = toInt(r.maxPrice);
        if (n === null || n < 1) errs[r.uid] = "Enter the price in whole rupees, such as 1500.";
        else config.maxPrice = n;
      }
      if (r.type === "collection") {
        if (!r.collectionSlug) errs[r.uid] = "Choose which collection to show.";
        else config.collectionSlug = r.collectionSlug;
      }
      return { type: r.type, enabled: r.enabled, title: r.title.trim(), subtitle: r.subtitle.trim(), config };
    });
    setLocal(errs);
    if (Object.keys(errs).length) return;
    const r = await act.run("save", () => call<{ settings: Settings }>("/admin/settings", { method: "PUT", body: { homeSections: body } }));
    if (r) {
      onSaved(r.settings);
      toast("Home page saved");
    }
  }

  const removing = rows.find((r) => r.uid === removeUid);

  return (
    <Card title="Home page sections">
      <p className="mb-3 text-sm text-ink-muted">Drag to change the order. Sections that are off stay out of the home page.</p>
      {rows.length === 0 ? (
        <Empty>The home page has no sections yet. Add one below, then save.</Empty>
      ) : (
        <Sortable
          items={rows}
          keyOf={(r) => r.uid}
          onReorder={setRows}
          label="section"
          className="space-y-3"
          itemClassName="rounded-md border border-line bg-white"
          render={(r, _i, handle) => (
            <div className="p-2 sm:p-3">
              <div className="flex items-center gap-2">
                {handle}
                <p className="min-w-0 flex-1 font-semibold">{HOME_SECTION_LABEL[r.type] ?? r.type}</p>
                <Button variant="ghost" onClick={() => setRemoveUid(r.uid)} aria-label={`Remove ${HOME_SECTION_LABEL[r.type] ?? r.type}`}>
                  Remove
                </Button>
              </div>
              <div className="px-1 pb-1 sm:px-2">
                <Toggle label="Show on the home page" checked={r.enabled} onChange={(v) => patch(r.uid, { enabled: v })} />
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <Input label="Title" optional maxLength={80} value={r.title} onChange={(e) => patch(r.uid, { title: e.target.value })} />
                  <Input label="Line under the title" optional maxLength={200} value={r.subtitle} onChange={(e) => patch(r.uid, { subtitle: e.target.value })} />
                  {r.type === "price_collection" && (
                    <Input label="Show pieces up to (Rs)" inputMode="numeric" value={r.maxPrice} onChange={(e) => patch(r.uid, { maxPrice: e.target.value })} error={local[r.uid]} />
                  )}
                  {r.type === "collection" && (
                    <Select label="Collection" value={r.collectionSlug} onChange={(e) => patch(r.uid, { collectionSlug: e.target.value })} error={local[r.uid]} hint={collections.error ?? (cols.length === 0 && !collections.loading ? "Create a collection first, under Collections." : undefined)}>
                      <option value="">Choose a collection</option>
                      {cols.map((c) => (
                        <option key={c.id} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                      {r.collectionSlug && !cols.some((c) => c.slug === r.collectionSlug) && <option value={r.collectionSlug}>{r.collectionSlug}</option>}
                    </Select>
                  )}
                </div>
              </div>
            </div>
          )}
        />
      )}

      <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-line pt-4">
        <div className="min-w-0 flex-1 sm:max-w-xs">
          <Select label="Add a section" value={addType} onChange={(e) => setAddType(e.target.value)}>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {HOME_SECTION_LABEL[t]}
              </option>
            ))}
          </Select>
        </div>
        <Button
          variant="secondary"
          className="min-h-12"
          disabled={rows.length >= 20}
          onClick={() => setRows((rs) => [...rs, toRow({ type: addType, enabled: true, title: "", subtitle: "", config: {} })])}
        >
          Add section
        </Button>
      </div>

      <div className="mt-5 space-y-3">
        {(act.error || Object.keys(local).length > 0) && <Notice tone="error">{Object.keys(local).length > 0 ? "Please check the highlighted fields." : act.error}</Notice>}
        <Button loading={act.busy === "save"} loadingText="Saving…" onClick={() => void save()}>
          Save home page
        </Button>
      </div>

      <Confirm
        open={!!removing}
        onClose={() => setRemoveUid(null)}
        onConfirm={() => {
          setRows((rs) => rs.filter((r) => r.uid !== removeUid));
          setRemoveUid(null);
        }}
        title="Remove this section?"
        confirmLabel="Remove section"
      >
        <p>
          {removing ? HOME_SECTION_LABEL[removing.type] ?? removing.type : "This section"} will leave the home page once you save. You can add it again later.
        </p>
      </Confirm>
    </Card>
  );
}
