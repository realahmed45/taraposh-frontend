"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Notice } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Sortable } from "@/components/admin/Sortable";
import { Card, Empty, Toggle } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { newId } from "@/lib/format";
import { useAction } from "@/lib/admin/hooks";
import type { MenuItem, Settings } from "@/lib/admin/types";

interface Props {
  settings: Settings;
  onSaved: (s: Settings) => void;
}

const LINK_RE = /^(\/|https:\/\/)/;

/** The thin bar across the top of the shop. */
export function Announcement({ settings, onSaved }: Props) {
  const toast = useToast();
  const act = useAction();
  const a = settings.announcement ?? { text: "", link: "", active: false };
  const [text, setText] = useState(a.text ?? "");
  const [link, setLink] = useState(a.link ?? "");
  const [active, setActive] = useState(!!a.active);
  const [local, setLocal] = useState<Record<string, string>>({});

  async function save() {
    const errs: Record<string, string> = {};
    if (active && !text.trim()) errs.text = "Write the message, or turn the bar off.";
    if (link.trim() && !LINK_RE.test(link.trim())) errs.link = "Links start with / or https://";
    setLocal(errs);
    if (Object.keys(errs).length) return;
    const r = await act.run("save", () => call<{ settings: Settings }>("/admin/settings", { method: "PUT", body: { announcement: { text: text.trim(), link: link.trim(), active } } }));
    if (r) {
      onSaved(r.settings);
      toast(active ? "Announcement is showing" : "Announcement saved");
    }
  }

  return (
    <Card title="Announcement bar">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Toggle label="Show the bar at the top of the shop" checked={active} onChange={setActive} />
        <Input label="Message" maxLength={160} value={text} onChange={(e) => setText(e.target.value)} hint={`${text.length} of 160 characters`} error={local.text ?? act.fields["announcement.text"]} placeholder="Free delivery on orders over Rs 3,000" />
        <Input label="Link" optional maxLength={200} value={link} onChange={(e) => setLink(e.target.value)} hint="Where a tap on the bar goes, such as /c/earrings" error={local.link ?? act.fields["announcement.link"]} />
        {act.error && <Notice tone="error">{act.error}</Notice>}
        <Button type="submit" loading={act.busy === "save"} loadingText="Saving…">
          Save announcement
        </Button>
      </form>
    </Card>
  );
}

interface Row extends MenuItem {
  uid: string;
}

/** One menu: label and link per row, drag to reorder. */
export function MenuEditor({ settings, onSaved, which }: Props & { which: "menu" | "footerMenu" }) {
  const toast = useToast();
  const act = useAction();
  const max = which === "menu" ? 12 : 20;
  const [rows, setRows] = useState<Row[]>(() => (settings[which] ?? []).map((m) => ({ uid: newId(8), label: m.label ?? "", href: m.href ?? "" })));
  const [local, setLocal] = useState<Record<string, string>>({});

  const patch = (uid: string, p: Partial<MenuItem>) => setRows((rs) => rs.map((r) => (r.uid === uid ? { ...r, ...p } : r)));

  async function save() {
    const errs: Record<string, string> = {};
    for (const r of rows) {
      if (!r.label.trim()) errs[`${r.uid}.label`] = "Give this link a name.";
      if (!LINK_RE.test(r.href.trim())) errs[`${r.uid}.href`] = "Links start with / or https://";
    }
    setLocal(errs);
    if (Object.keys(errs).length) return;
    const body = { [which]: rows.map((r) => ({ label: r.label.trim(), href: r.href.trim() })) };
    const r = await act.run("save", () => call<{ settings: Settings }>("/admin/settings", { method: "PUT", body }));
    if (r) {
      onSaved(r.settings);
      toast(which === "menu" ? "Menu saved" : "Footer menu saved");
    }
  }

  return (
    <Card title={which === "menu" ? "Main menu" : "Footer menu"}>
      <p className="mb-3 text-sm text-ink-muted">{which === "menu" ? "Shown at the top of every page. Up to 12 links." : "Shown at the bottom of every page. Up to 20 links."}</p>
      {rows.length === 0 ? (
        <Empty>No links yet. Add the first one below.</Empty>
      ) : (
        <Sortable
          items={rows}
          keyOf={(r) => r.uid}
          onReorder={setRows}
          label="link"
          className="space-y-2"
          itemClassName="rounded-md border border-line bg-white"
          render={(r, i, handle) => (
            <div className="flex items-start gap-1 p-2">
              <div className="pt-6">{handle}</div>
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                <Input label="Name" maxLength={40} value={r.label} onChange={(e) => patch(r.uid, { label: e.target.value })} error={local[`${r.uid}.label`] ?? act.fields[`${which}.${i}.label`]} />
                <Input label="Link" maxLength={200} value={r.href} onChange={(e) => patch(r.uid, { href: e.target.value })} placeholder="/c/earrings" error={local[`${r.uid}.href`] ?? act.fields[`${which}.${i}.href`]} />
              </div>
              <div className="pt-6">
                <button type="button" onClick={() => setRows((rs) => rs.filter((x) => x.uid !== r.uid))} aria-label={`Remove ${r.label || "this link"}`} className="grid size-11 place-items-center rounded-md text-ink-muted hover:bg-error-bg hover:text-error">
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>
            </div>
          )}
        />
      )}
      <div className="mt-4 space-y-3">
        {act.error && <Notice tone="error">{act.error}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={rows.length >= max} onClick={() => setRows((rs) => [...rs, { uid: newId(8), label: "", href: "/" }])}>
            Add link
          </Button>
          <Button loading={act.busy === "save"} loadingText="Saving…" onClick={() => void save()}>
            {which === "menu" ? "Save menu" : "Save footer menu"}
          </Button>
        </div>
      </div>
    </Card>
  );
}
