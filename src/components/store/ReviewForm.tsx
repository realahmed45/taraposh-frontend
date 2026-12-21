"use client";

import { useEffect, useState } from "react";
import { STAR_PATH } from "@/components/brand-paths";
import { Picture } from "@/components/Picture";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Input, Notice, Textarea } from "@/components/ui/Field";
import { ApiError, call, errorMessage } from "@/lib/client";
import { cx } from "@/lib/format";
import { QuoteLoading } from "./BagContents";
import { EmptyState } from "./Constellation";

interface Data {
  orderNumber: string;
  name: string;
  items: { productId: string; title: string; image: string; reviewed: boolean }[];
}

function One({ token, item, defaultName }: { token: string; item: Data["items"][number]; defaultName: string }) {
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [name, setName] = useState(defaultName);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(item.reviewed ? "You've already reviewed this piece. Thank you!" : "");

  return (
    <li className="rounded-md bg-white p-5">
      <div className="flex items-center gap-3">
        <span className="block h-20 w-16 shrink-0 overflow-hidden rounded-sm bg-chaandi">{item.image && <Picture src={item.image} alt="" sizes="64px" />}</span>
        <p className="font-medium">{item.title}</p>
      </div>
      {done ? (
        <Notice tone="success" title={done} className="mt-4" />
      ) : (
        <form
          className="mt-4 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!rating) return setErr("Tap a star to give your rating.");
            if (!name.trim()) return setErr("Add the name to show with your review.");
            setBusy(true);
            setErr(null);
            try {
              const r = await call<{ message: string }>(`/review/${encodeURIComponent(token)}`, { body: { productId: item.productId, rating, body: body.trim(), name: name.trim() } });
              setDone(r.message);
            } catch (e2) {
              setErr(errorMessage(e2));
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold">Your rating</legend>
            <div className="flex gap-1" role="radiogroup">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} out of 5`} onClick={() => setRating(n)} className="grid size-11 place-items-center rounded-full">
                  <svg viewBox="0 0 24 24" className={cx("size-8 transition-colors", n <= rating ? "text-sona" : "text-line")} aria-hidden="true">
                    <path d={STAR_PATH} fill="currentColor" />
                  </svg>
                </button>
              ))}
            </div>
          </fieldset>
          <Textarea label="Your review" optional rows={3} maxLength={1500} value={body} onChange={(e) => setBody(e.target.value)} hint="Honest is best, good or bad. It helps other shoppers." />
          <Input label="Name to show" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          {err && <Notice tone="error" title={err} />}
          <Button type="submit" loading={busy}>
            Send review
          </Button>
        </form>
      )}
    </li>
  );
}

export function ReviewForm({ token }: { token: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call<Data>(`/review/${encodeURIComponent(token)}`)
      .then(setData)
      .catch((e: ApiError) => setError(e.message));
  }, [token]);

  if (error)
    return (
      <EmptyState title="This review link isn't valid any more" action={<ButtonLink href="/shop">Browse the collection</ButtonLink>}>
        {error}
      </EmptyState>
    );
  if (!data) return <QuoteLoading />;
  return (
    <div className="container-page max-w-2xl pb-10 pt-8 lg:pt-14">
      <h1 className="text-[32px] lg:text-5xl">How did we do, {data.name}?</h1>
      <p className="mt-2 text-ink-muted">Order {data.orderNumber}. Reviews appear on the site after we&apos;ve checked them for spam. We don&apos;t remove honest criticism.</p>
      <ul className="mt-6 space-y-4">
        {data.items.map((i) => (
          <One key={i.productId} token={token} item={i} defaultName={data.name} />
        ))}
      </ul>
    </div>
  );
}
