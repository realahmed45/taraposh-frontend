"use client";

import Link from "next/link";
import { useId } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Notice } from "@/components/ui/Field";
import { cx } from "@/lib/format";
import { PAYMENT_LABEL, PAYMENT_TONE, STATUS_LABEL, STATUS_TONE } from "@/lib/admin/labels";
import type { OrderStatus, PaymentStatus, Tone } from "@/lib/admin/labels";

/** Page title with an optional back link and actions on the right. */
export function PageHeader({ title, back, backLabel = "Back", actions, sub }: { title: ReactNode; back?: string; backLabel?: string; actions?: ReactNode; sub?: ReactNode }) {
  return (
    <header className="mb-5">
      {back && (
        <Link href={back} className="mb-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ink-muted hover:text-raat">
          <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m12 5-5 5 5 5" />
          </svg>
          {backLabel}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[26px] sm:text-3xl">{title}</h1>
          {sub && <p className="mt-1 text-sm text-ink-muted">{sub}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function Card({ title, actions, children, className, pad = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cx("rounded-lg border border-line bg-white", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          {title && <h2 className="text-lg">{title}</h2>}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={pad ? "p-4" : ""}>{children}</div>
    </section>
  );
}

const badgeTones: Record<Tone, string> = {
  neutral: "bg-chaandi text-ink",
  success: "bg-success-bg text-success",
  warning: "bg-warning-bg text-warning",
  error: "bg-error-bg text-error",
  night: "bg-raat text-white",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold", badgeTones[tone], className)}>{children}</span>;
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={STATUS_TONE[status] ?? "neutral"}>{STATUS_LABEL[status] ?? status}</Badge>;
}

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  return <Badge tone={PAYMENT_TONE[status] ?? "neutral"}>{PAYMENT_LABEL[status] ?? status}</Badge>;
}

/** Grey bars while a list loads. */
export function Loading({ rows = 4, label = "Loading" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-2.5">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-md bg-raat/[0.06]" />
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Notice tone="error" title="We couldn't load this">
      <p>{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Notice>
  );
}

/** One line saying what will appear here, and one clear next step. */
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line bg-white px-5 py-10 text-center">
      <p className="mx-auto max-w-md text-ink-muted">{children}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/**
 * The three states every list needs. Shows `children` only when there is data;
 * keeps showing it (dimmed) while a reload is in flight.
 */
export function ListState({
  loading,
  error,
  onRetry,
  hasData,
  isEmpty,
  empty,
  rows,
  children,
}: {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  hasData: boolean;
  isEmpty: boolean;
  empty: ReactNode;
  rows?: number;
  children: ReactNode;
}) {
  if (error && !hasData) return <ErrorState message={error} onRetry={onRetry} />;
  if (!hasData) return <Loading rows={rows} />;
  return (
    <div className={cx(loading && "opacity-60 transition-opacity")} aria-busy={loading || undefined}>
      {error && <Notice tone="error" className="mb-3">{error}</Notice>}
      {isEmpty ? empty : children}
    </div>
  );
}

/** Ask before anything that can't be undone. */
export function Confirm({
  open,
  onClose,
  onConfirm,
  title,
  children,
  confirmLabel,
  loading,
  danger = true,
  error,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  loading?: boolean;
  danger?: boolean;
  error?: string | null;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Keep as it is
          </Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="space-y-3 text-[15px]">
        {children}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Dialog>
  );
}

/** A labelled on/off switch with a 44px tap target. */
export function Toggle({ label, hint, checked, onChange, disabled }: { label: ReactNode; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-start gap-3 py-1.5">
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <label htmlFor={id} className={cx("flex min-h-8 flex-1 cursor-pointer items-start gap-3 rounded-md peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-rani", disabled && "cursor-not-allowed opacity-60")}>
        <span aria-hidden="true" className={cx("relative mt-0.5 inline-block h-7 w-12 shrink-0 rounded-full transition-colors", checked ? "bg-success" : "bg-line")}>
          <span className={cx("absolute top-0.5 size-6 rounded-full bg-white shadow transition-[left]", checked ? "left-[22px]" : "left-0.5")} />
        </span>
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold text-ink">{label}</span>
          {hint && <span className="block text-sm text-ink-muted">{hint}</span>}
        </span>
      </label>
    </div>
  );
}

/** A plain checkbox with a comfortable tap target. */
export function Check({ label, checked, onChange, disabled, className }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; className?: string }) {
  return (
    <label className={cx("flex min-h-11 cursor-pointer items-center gap-3 text-[15px]", disabled && "cursor-not-allowed opacity-60", className)}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="size-5 shrink-0 accent-raat" />
      <span className="min-w-0">{label}</span>
    </label>
  );
}

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
      <Button variant="secondary" size="md" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </Button>
      <span className="tnum text-sm text-ink-muted">
        Page {page} of {pages}
      </span>
      <Button variant="secondary" size="md" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </Button>
    </nav>
  );
}

/** Filter chips that scroll sideways inside their own strip on a phone. */
export function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            "min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors",
            o.value === value ? "border-raat bg-raat text-white" : "border-line bg-white text-ink hover:border-raat",
          )}
        >
          {o.label}
          {o.count !== undefined && <span className="tnum ml-1.5 opacity-75">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** A headline number. */
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4">
      <p className="text-sm text-ink-muted">{label}</p>
      <p className="tnum mt-1 font-display text-2xl text-raat">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

/** A plain CSS bar for reports: no chart library. */
export function Bar({ value, max, tone = "night" }: { value: number; max: number; tone?: "night" | "sona" | "success" | "error" }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const bg = { night: "bg-raat", sona: "bg-sona", success: "bg-success", error: "bg-error" }[tone];
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-chaandi" aria-hidden="true">
      <div className={cx("h-full rounded-full", bg)} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** A small square product photo for lists. */
export function Thumb({ src, alt = "", size = 48 }: { src?: string | null; alt?: string; size?: number }) {
  return (
    <span className="block shrink-0 overflow-hidden rounded-md bg-chaandi" style={{ width: size, height: Math.round(size * 1.25) }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- admin thumbnails come straight from storage
        <img src={src} alt={alt} loading="lazy" decoding="async" className="size-full object-cover" />
      ) : null}
    </span>
  );
}

/** Label and value on one line, for detail cards. */
export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-[15px]">
      <span className="shrink-0 text-ink-muted">{label}</span>
      <span className="min-w-0 break-words text-right">{children}</span>
    </div>
  );
}
