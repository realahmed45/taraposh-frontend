"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Badge, Card, Confirm, Empty, ListState, Toggle } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { toInt, useAction, useLoad } from "@/lib/admin/hooks";

interface FaqItem {
  id: string;
  question: string;
  answer: string;
  group: string;
  order: number;
  published: boolean;
}

interface Draft {
  id: string | null;
  question: string;
  answer: string;
  group: string;
  order: string;
  published: boolean;
}

/** Questions and answers, grouped. */
export function Faq() {
  const toast = useToast();
  const { data, loading, error, reload } = useLoad<{ items: FaqItem[] }>("/admin/faq");
  const [draft, setDraft] = useState<Draft | null>(null);
  const items = data?.items ?? [];
  const groups = Array.from(new Set(items.map((i) => i.group || "General")));

  function blank(group = "General"): Draft {
    const inGroup = items.filter((i) => (i.group || "General") === group);
    return { id: null, question: "", answer: "", group, order: String(inGroup.reduce((m, i) => Math.max(m, i.order + 1), 0)), published: true };
  }

  return (
    <Card title="FAQ" actions={<Button onClick={() => setDraft(blank())}>Add question</Button>}>
      <ListState
        loading={loading}
        error={error}
        onRetry={reload}
        hasData={!!data}
        isEmpty={items.length === 0}
        empty={<Empty action={<Button onClick={() => setDraft(blank())}>Add question</Button>}>Questions customers often ask will appear here. Add the first one.</Empty>}
      >
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base">{g}</h3>
                <Button variant="ghost" onClick={() => setDraft(blank(g))} aria-label={`Add a question to ${g}`}>
                  Add here
                </Button>
              </div>
              <ul className="divide-y divide-line border-t border-line">
                {items
                  .filter((i) => (i.group || "General") === g)
                  .map((i) => (
                    <li key={i.id} className="flex items-start gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">
                          {i.question} {!i.published && <Badge className="ml-1">Hidden</Badge>}
                        </p>
                        <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-sm text-ink-muted">{i.answer}</p>
                      </div>
                      <Button variant="secondary" onClick={() => setDraft({ id: i.id, question: i.question, answer: i.answer, group: i.group || "General", order: String(i.order ?? 0), published: i.published })} aria-label={`Edit: ${i.question}`}>
                        Edit
                      </Button>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      </ListState>

      {draft && (
        <FaqForm
          key={draft.id ?? `new-${draft.group}`}
          initial={draft}
          groups={groups}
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

function FaqForm({ initial, groups, onClose, onDone }: { initial: Draft; groups: string[]; onClose: () => void; onDone: (message: string) => void }) {
  const act = useAction();
  const [d, setD] = useState(initial);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isNew = d.id === null;

  async function save() {
    const order = toInt(d.order || "0");
    setOrderError(order === null ? "Enter a whole number." : null);
    if (order === null) return;
    const body = { question: d.question.trim(), answer: d.answer.trim(), group: d.group.trim() || "General", order, published: d.published };
    const r = await act.run("save", () => (isNew ? call("/admin/faq", { method: "POST", body }) : call(`/admin/faq/${d.id}`, { method: "PUT", body })));
    if (r !== undefined) onDone(isNew ? "Question added" : "Question saved");
  }

  async function remove() {
    const r = await act.run("delete", () => call(`/admin/faq/${d.id}`, { method: "DELETE" }));
    if (r !== undefined) onDone("Question deleted");
  }

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        title={isNew ? "Add question" : "Edit question"}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            {isNew ? <span /> : (
              <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={act.busy !== null}>
                Delete
              </Button>
            )}
            <Button loading={act.busy === "save"} loadingText="Saving…" onClick={() => void save()}>
              {isNew ? "Add question" : "Save question"}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input label="Question" maxLength={200} value={d.question} onChange={(e) => setD({ ...d, question: e.target.value })} error={act.fields.question} />
          <Textarea label="Answer" rows={6} maxLength={3000} value={d.answer} onChange={(e) => setD({ ...d, answer: e.target.value })} error={act.fields.answer} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Input label="Group" maxLength={40} list="faq-groups" value={d.group} onChange={(e) => setD({ ...d, group: e.target.value })} hint="Such as Delivery or Payment" error={act.fields.group} />
              <datalist id="faq-groups">
                {groups.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>
            <Input label="Position in the group" inputMode="numeric" value={d.order} onChange={(e) => setD({ ...d, order: e.target.value })} hint="Lower numbers come first" error={orderError ?? act.fields.order} />
          </div>
          <Toggle label="Show this question in the shop" checked={d.published} onChange={(v) => setD({ ...d, published: v })} />
          {act.error && !confirmDelete && <Notice tone="error">{act.error}</Notice>}
        </div>
      </Dialog>
      <Confirm open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={() => void remove()} title="Delete this question?" confirmLabel="Delete question" loading={act.busy === "delete"} error={act.error}>
        <p>{`"${d.question}" will be removed from the FAQ. This can't be undone.`}</p>
      </Confirm>
    </>
  );
}
