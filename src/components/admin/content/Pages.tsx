"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Badge, Card, Confirm, Empty, ListState, Toggle } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { pkDate } from "@/lib/format";
import { useAction, useLoad } from "@/lib/admin/hooks";

interface Page {
  id: string;
  slug: string;
  title: string;
  body: string;
  seoDescription: string;
  needsReview: boolean;
  published: boolean;
  updatedAt: string;
}

type Draft = Omit<Page, "updatedAt" | "id"> & { id: string | null };

/** Policy and info pages. Pages drafted by the system are flagged until the owner saves them. */
export function Pages() {
  const toast = useToast();
  const { data, loading, error, reload } = useLoad<{ pages: Page[] }>("/admin/pages");
  const [draft, setDraft] = useState<Draft | null>(null);
  const pages = data?.pages ?? [];
  const toReview = pages.filter((p) => p.needsReview).length;
  const blank: Draft = { id: null, slug: "", title: "", body: "", seoDescription: "", needsReview: false, published: true };

  return (
    <Card title="Pages" actions={<Button onClick={() => setDraft(blank)}>New page</Button>}>
      {toReview > 0 && (
        <Notice tone="warning" title={`${toReview} ${toReview === 1 ? "page needs" : "pages need"} your review`} className="mb-4">
          These were drafted for you. Read each one, change what is not right for your shop, and save it before you launch. Your own numbers and details go in{" "}
          <Link href="/admin/settings?tab=facts" className="font-semibold underline underline-offset-2">
            Settings, Shop facts
          </Link>
          , not in the page text.
        </Notice>
      )}
      <ListState
        loading={loading}
        error={error}
        onRetry={reload}
        hasData={!!data}
        isEmpty={pages.length === 0}
        empty={<Empty action={<Button onClick={() => setDraft(blank)}>New page</Button>}>Your policy pages will appear here, such as Delivery and Exchange. Add the first one.</Empty>}
      >
        <ul className="divide-y divide-line">
          {pages.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{p.title}</p>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
                  <span className="break-all">/p/{p.slug}</span>
                  <span>Saved {pkDate(p.updatedAt)}</span>
                  {p.needsReview && <Badge tone="warning">Needs your review</Badge>}
                  {!p.published && <Badge>Hidden</Badge>}
                </p>
              </div>
              <Button variant="secondary" onClick={() => setDraft({ id: p.id, slug: p.slug, title: p.title, body: p.body ?? "", seoDescription: p.seoDescription ?? "", needsReview: p.needsReview, published: p.published })} aria-label={`Edit ${p.title}`}>
                {p.needsReview ? "Review" : "Edit"}
              </Button>
            </li>
          ))}
        </ul>
      </ListState>

      {draft && (
        <PageForm
          key={draft.id ?? "new"}
          initial={draft}
          onClose={() => setDraft(null)}
          onDone={(msg) => {
            setDraft(null);
            toast(msg);
            reload();
          }}
        />
      )}
    </Card>
  );
}

function PageForm({ initial, onClose, onDone }: { initial: Draft; onClose: () => void; onDone: (message: string) => void }) {
  const act = useAction();
  const [d, setD] = useState(initial);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isNew = d.id === null;

  async function save() {
    const body = { title: d.title.trim(), body: d.body, seoDescription: d.seoDescription.trim(), published: d.published };
    const r = await act.run("save", () =>
      isNew ? call("/admin/pages", { method: "POST", body: { ...body, ...(d.slug.trim() ? { slug: d.slug.trim() } : {}) } }) : call(`/admin/pages/${d.id}`, { method: "PUT", body }),
    );
    if (r !== undefined) onDone(isNew ? "Page added" : initial.needsReview ? "Page saved and marked as reviewed" : "Page saved");
  }

  async function remove() {
    const r = await act.run("delete", () => call(`/admin/pages/${d.id}`, { method: "DELETE" }));
    if (r !== undefined) onDone("Page deleted");
  }

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        title={isNew ? "New page" : d.title || "Edit page"}
        wide
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            {isNew ? <span /> : (
              <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={act.busy !== null}>
                Delete page
              </Button>
            )}
            <Button loading={act.busy === "save"} loadingText="Saving…" onClick={() => void save()}>
              {isNew ? "Add page" : "Save page"}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {initial.needsReview && (
            <Notice tone="warning" title="Needs your review">
              This page was drafted for you. Saving marks this page as reviewed.
            </Notice>
          )}
          <Input label="Title" maxLength={120} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} error={act.fields.title} />
          {isNew ? (
            <Input label="Web address" optional maxLength={80} value={d.slug} onChange={(e) => setD({ ...d, slug: e.target.value })} hint="Leave empty to make it from the title. It can't be changed later." error={act.fields.slug} />
          ) : (
            <p className="break-all text-sm text-ink-muted">Web address: /p/{d.slug}</p>
          )}
          <Textarea
            label="Text"
            rows={16}
            maxLength={60000}
            value={d.body}
            onChange={(e) => setD({ ...d, body: e.target.value })}
            className="font-mono text-sm"
            hint="Markdown: ## Heading, **bold**, - list item, [link text](/p/delivery). Leave an empty line between paragraphs. Names in double braces, like {{exchange_days}}, are filled from Settings, Shop facts; while a fact is empty its sentence is left off the page."
            error={act.fields.body}
          />
          <Textarea label="Search description" optional rows={2} maxLength={170} value={d.seoDescription} onChange={(e) => setD({ ...d, seoDescription: e.target.value })} hint={`Shown under the page title on Google. ${d.seoDescription.length} of 170 characters.`} error={act.fields.seoDescription} />
          <Toggle label="Show this page in the shop" checked={d.published} onChange={(v) => setD({ ...d, published: v })} />
          {act.error && !confirmDelete && <Notice tone="error">{act.error}</Notice>}
        </div>
      </Dialog>
      <Confirm open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={() => void remove()} title="Delete this page?" confirmLabel="Delete page" loading={act.busy === "delete"} error={act.error}>
        <p>{`"${d.title}" will be removed from the shop. Links to it will stop working. This can't be undone.`}</p>
      </Confirm>
    </>
  );
}
