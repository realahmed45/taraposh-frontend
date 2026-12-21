"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Badge, Card, Confirm, Empty, ListState, Toggle } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { rs } from "@/lib/format";
import { toInt, useAction, useLoad } from "@/lib/admin/hooks";
import type { City } from "@/lib/admin/types";

interface Draft {
  id: string | null;
  name: string;
  province: string;
  deliveryFee: string;
  etaMinDays: string;
  etaMaxDays: string;
  codAvailable: boolean;
  active: boolean;
}

function toDraft(c: City | null, defaultFee: number): Draft {
  return c
    ? { id: c.id, name: c.name, province: c.province ?? "", deliveryFee: String(c.deliveryFee), etaMinDays: String(c.etaMinDays), etaMaxDays: String(c.etaMaxDays), codAvailable: c.codAvailable, active: c.active }
    : { id: null, name: "", province: "", deliveryFee: String(defaultFee), etaMinDays: "2", etaMaxDays: "5", codAvailable: true, active: true };
}

/** Cities customers can choose at checkout: fee, delivery days, cash on delivery, on or off. */
export function CitiesSection({ defaultFee }: { defaultFee: number }) {
  const toast = useToast();
  const { data, loading, error, reload } = useLoad<{ cities: City[] }>("/admin/cities");
  const [q, setQ] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [local, setLocal] = useState<Record<string, string>>({});
  const [bulkFee, setBulkFee] = useState("");
  const [bulkErr, setBulkErr] = useState<string | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const act = useAction();

  const cities = data?.cities ?? [];
  const shown = q.trim() ? cities.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase())) : cities;

  function open(c: City | null) {
    act.clear();
    setLocal({});
    setDraft(toDraft(c, defaultFee));
  }

  async function saveCity() {
    if (!draft) return;
    const errs: Record<string, string> = {};
    const fee = toInt(draft.deliveryFee);
    const min = toInt(draft.etaMinDays);
    const max = toInt(draft.etaMaxDays);
    if (draft.name.trim().length < 2) errs.name = "Enter the city name.";
    if (fee === null || fee < 0 || fee > 5000) errs.deliveryFee = "Enter whole rupees, 0 to 5,000.";
    if (min === null || min < 0 || min > 30) errs.etaMinDays = "Enter days, 0 to 30.";
    if (max === null || max < 0 || max > 60) errs.etaMaxDays = "Enter days, 0 to 60.";
    else if (min !== null && max < min) errs.etaMaxDays = "Must be the same as or more than the shortest.";
    setLocal(errs);
    if (Object.keys(errs).length) return;
    const body = { name: draft.name.trim(), province: draft.province.trim(), deliveryFee: fee, etaMinDays: min, etaMaxDays: max, codAvailable: draft.codAvailable, active: draft.active };
    const ok = await act.run("city", () => (draft.id ? call(`/admin/cities/${draft.id}`, { method: "PUT", body }) : call("/admin/cities", { method: "POST", body })));
    if (ok !== undefined) {
      toast(draft.id ? "City saved" : `${body.name} added`);
      setDraft(null);
      reload();
    }
  }

  async function quickToggle(c: City, patch: Partial<Pick<City, "active" | "codAvailable">>) {
    const ok = await act.run(`t:${c.id}`, () => call(`/admin/cities/${c.id}`, { method: "PUT", body: patch }));
    if (ok !== undefined) {
      toast("City saved");
      reload();
    } else toast("That didn't save. Please try again.", "error");
  }

  function askBulk() {
    const n = toInt(bulkFee);
    if (n === null || n < 0 || n > 5000) {
      setBulkErr("Enter whole rupees, 0 to 5,000.");
      return;
    }
    setBulkErr(null);
    act.clear();
    setBulkOpen(true);
  }

  async function doBulk() {
    const n = toInt(bulkFee);
    if (n === null) return;
    const r = await act.run("bulk", () => call<{ updated: number }>("/admin/cities/bulk-fee", { method: "POST", body: { deliveryFee: n } }));
    if (r) {
      toast(`Every city now charges ${rs(n)}`);
      setBulkOpen(false);
      setBulkFee("");
      reload();
    }
  }

  const err = (k: string) => local[k] ?? act.fields[k];

  return (
    <Card
      title="Cities"
      actions={
        <Button variant="secondary" onClick={() => open(null)}>
          Add a city
        </Button>
      }
    >
      <div className="mb-4 max-w-sm">
        <Input label="Find a city" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Lahore" autoComplete="off" />
      </div>
      <ListState
        loading={loading}
        error={error}
        onRetry={reload}
        hasData={!!data}
        isEmpty={shown.length === 0}
        empty={
          <Empty action={cities.length === 0 ? <Button onClick={() => open(null)}>Add a city</Button> : undefined}>
            {cities.length === 0 ? "Cities you deliver to will be listed here with their fee and delivery time." : "No city matches that name."}
          </Empty>
        }
      >
        <ul className="divide-y divide-line">
          {shown.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <div className="min-w-0">
                <p className="font-semibold">
                  {c.name} {!c.active && <Badge tone="warning" className="ml-1">Off</Badge>} {!c.codAvailable && <Badge className="ml-1">No cash on delivery</Badge>}
                </p>
                <p className="tnum text-sm text-ink-muted">
                  {rs(c.deliveryFee)} · {c.etaMinDays} to {c.etaMaxDays} days{c.province ? ` · ${c.province}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" loading={act.busy === `t:${c.id}`} onClick={() => void quickToggle(c, { active: !c.active })}>
                  {c.active ? "Turn off" : "Turn on"}
                </Button>
                <Button variant="secondary" onClick={() => open(c)}>
                  Edit
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </ListState>

      <div className="mt-5 border-t border-line pt-4">
        <h3 className="text-base">Set one fee for every city</h3>
        <div className="mt-2 flex max-w-md flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1">
            <Input label="Delivery fee (Rs)" inputMode="numeric" value={bulkFee} onChange={(e) => setBulkFee(e.target.value)} error={bulkErr} />
          </div>
          <Button variant="secondary" className="min-h-12" onClick={askBulk}>
            Set for all cities
          </Button>
        </div>
      </div>

      <Dialog
        open={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.id ? "Edit city" : "Add a city"}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDraft(null)} disabled={act.busy === "city"}>
              Close
            </Button>
            <Button loading={act.busy === "city"} loadingText="Saving…" onClick={() => void saveCity()}>
              {draft?.id ? "Save changes" : "Add city"}
            </Button>
          </div>
        }
      >
        {draft && (
          <div className="space-y-4">
            <Input label="City" value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} error={err("name")} />
            <Input label="Province" optional value={draft.province} maxLength={40} onChange={(e) => setDraft({ ...draft, province: e.target.value })} error={err("province")} />
            <Input label="Delivery fee (Rs)" inputMode="numeric" value={draft.deliveryFee} onChange={(e) => setDraft({ ...draft, deliveryFee: e.target.value })} error={err("deliveryFee")} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Shortest (days)" inputMode="numeric" value={draft.etaMinDays} onChange={(e) => setDraft({ ...draft, etaMinDays: e.target.value })} error={err("etaMinDays")} />
              <Input label="Longest (days)" inputMode="numeric" value={draft.etaMaxDays} onChange={(e) => setDraft({ ...draft, etaMaxDays: e.target.value })} error={err("etaMaxDays")} />
            </div>
            <Toggle label="Cash on delivery" hint="Turn off for places where the courier can't collect cash." checked={draft.codAvailable} onChange={(v) => setDraft({ ...draft, codAvailable: v })} />
            <Toggle label="Show at checkout" checked={draft.active} onChange={(v) => setDraft({ ...draft, active: v })} />
            {act.error && <Notice tone="error">{act.error}</Notice>}
          </div>
        )}
      </Dialog>

      <Confirm open={bulkOpen} onClose={() => setBulkOpen(false)} onConfirm={() => void doBulk()} title="Change the fee for every city?" confirmLabel="Set for all cities" loading={act.busy === "bulk"} error={act.error}>
        <p>
          All {cities.length} cities will charge <span className="tnum font-semibold">{rs(toInt(bulkFee) ?? 0)}</span>. Their current fees will be replaced.
        </p>
      </Confirm>
    </Card>
  );
}
