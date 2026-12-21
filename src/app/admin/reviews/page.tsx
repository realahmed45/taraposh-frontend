"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Badge, Chips, Confirm, Empty, ListState, PageHeader } from "@/components/admin/ui";
import { call, errorMessage } from "@/lib/client";
import { cx, pkDate } from "@/lib/format";
import { useAction, useLoad } from "@/lib/admin/hooks";

type Status = "pending" | "approved" | "removed";
type Reason = "spam" | "abuse";

interface Review {
  id: string;
  name: string;
  city: string;
  rating: number;
  body: string;
  status: Status;
  removedReason: string;
  createdAt: string;
  product?: { title: string; slug: string } | null;
}

function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`${rating} out of 5 stars`} className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} viewBox="0 0 20 20" className={cx("size-4", n <= rating ? "text-sona" : "text-line")} fill="currentColor" aria-hidden="true">
          <path d="m10 1.8 2.5 5.3 5.7.7-4.2 4 1.1 5.7L10 14.7l-5.1 2.8L6 11.8l-4.2-4 5.7-.7L10 1.8Z" />
        </svg>
      ))}
    </span>
  );
}

const EMPTY: Record<Status, string> = {
  pending: "New reviews wait here until you approve them. Customers are asked for one a few days after delivery.",
  approved: "Reviews you approve appear here and on the product page. Check the Waiting tab for new ones.",
  removed: "Reviews removed as spam or abuse are kept here for your records. Nothing has been removed.",
};

export default function ReviewsPage() {
  const toast = useToast();
  const [status, setStatus] = useState<Status>("pending");
  const { data, loading, error, reload } = useLoad<{ reviews: Review[] }>(`/admin/reviews?status=${status}`);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Review | null>(null);
  const [reason, setReason] = useState<Reason | "">("");
  const act = useAction();
  const reviews = data?.reviews ?? [];

  async function approve(r: Review) {
    setBusyId(r.id);
    try {
      await call(`/admin/reviews/${r.id}`, { method: "POST", body: { action: "approve" } });
      toast("Review approved. It now shows on the product page.");
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusyId(null);
    }
  }

  async function remove() {
    if (!removing || !reason) return;
    const r = await act.run("remove", () => call(`/admin/reviews/${removing.id}`, { method: "POST", body: { action: "remove", reason } }));
    if (r !== undefined) {
      setRemoving(null);
      toast(`Review removed as ${reason}`);
      reload();
    }
  }

  return (
    <>
      <PageHeader title="Reviews" sub="Approve what customers wrote. Honest reviews stay, including the unhappy ones." />
      <div className="mb-4">
        <Chips<Status>
          label="Review status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "pending", label: "Waiting" },
            { value: "approved", label: "Approved" },
            { value: "removed", label: "Removed" },
          ]}
        />
      </div>
      <ListState loading={loading} error={error} onRetry={reload} hasData={!!data} isEmpty={reviews.length === 0} empty={<Empty>{EMPTY[status]}</Empty>}>
        <ul className="space-y-3">
          {reviews.map((r) => (
            <li key={r.id} className="rounded-lg border border-line bg-white p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Stars rating={r.rating} />
                <span className="font-semibold">{r.name}</span>
                {r.city && <span className="text-sm text-ink-muted">{r.city}</span>}
                <span className="text-sm text-ink-muted">{pkDate(r.createdAt)}</span>
                {r.status === "removed" && <Badge tone="error">Removed: {r.removedReason || "no reason"}</Badge>}
              </div>
              {r.body ? <p className="mt-2 whitespace-pre-line break-words text-[15px]">{r.body}</p> : <p className="mt-2 text-sm text-ink-muted">No words, only the rating.</p>}
              <p className="mt-2 text-sm text-ink-muted">
                On{" "}
                {r.product ? (
                  <a href={`/product/${r.product.slug}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-raat underline underline-offset-2">
                    {r.product.title}
                  </a>
                ) : (
                  "a piece that no longer exists"
                )}
              </p>
              {r.status !== "removed" ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {r.status === "pending" && (
                    <Button loading={busyId === r.id} loadingText="Approving…" onClick={() => void approve(r)}>
                      Approve
                    </Button>
                  )}
                  <Button
                    variant="danger"
                    disabled={busyId === r.id}
                    onClick={() => {
                      act.clear();
                      setReason("");
                      setRemoving(r);
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ) : (
                <div className="mt-3">
                  <Button variant="secondary" loading={busyId === r.id} loadingText="Restoring…" onClick={() => void approve(r)}>
                    Put it back
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </ListState>

      <Confirm
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => void remove()}
        title="Remove this review?"
        confirmLabel={reason ? `Remove as ${reason}` : "Choose a reason first"}
        loading={act.busy === "remove"}
        error={act.error}
      >
        <Notice tone="warning" title="Genuine negative reviews stay">
          A review can only be removed when it is spam or abuse. An honest review from an unhappy customer can&apos;t be removed. Every removal is recorded.
        </Notice>
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Why are you removing it?</legend>
          {(
            [
              { value: "spam", label: "Spam", hint: "Advertising, links, or nothing to do with the piece" },
              { value: "abuse", label: "Abuse", hint: "Insults, threats or hateful words" },
            ] as const
          ).map((o) => (
            <label key={o.value} className="flex min-h-12 cursor-pointer items-center gap-3 py-1">
              <input type="radio" name="remove-reason" value={o.value} checked={reason === o.value} onChange={() => setReason(o.value)} className="size-5 shrink-0 accent-raat" />
              <span>
                <span className="block font-semibold">{o.label}</span>
                <span className="block text-sm text-ink-muted">{o.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {removing && <p className="rounded-md bg-chaandi px-3 py-2 text-sm">{removing.body || "No words, only the rating."}</p>}
      </Confirm>
    </>
  );
}
