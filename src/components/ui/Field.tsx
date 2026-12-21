import { useId } from "react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cx } from "@/lib/format";

export const inputClass =
  "block w-full min-h-12 rounded-md border bg-white px-3.5 text-base text-ink placeholder:text-ink-muted/70 transition-colors focus:outline-none focus:border-raat focus:ring-2 focus:ring-raat/15 disabled:bg-chaandi disabled:text-ink-muted";

function Wrap({ id, label, hint, error, optional, children }: { id: string; label?: ReactNode; hint?: ReactNode; error?: string | null; optional?: boolean; children: ReactNode }) {
  return (
    <div>
      {label && (
        <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between gap-3 text-sm font-semibold text-ink">
          <span>{label}</span>
          {optional && <span className="text-xs font-normal text-ink-muted">Optional</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-err`} role="alert" className="mt-1.5 text-sm text-error">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface Common {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
}

export function Input({ label, hint, error, optional, className, id, ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Wrap id={fid} label={label} hint={hint} error={error} optional={optional}>
      <input id={fid} className={cx(inputClass, error ? "border-error" : "border-line", className)} aria-invalid={!!error || undefined} aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined} {...rest} />
    </Wrap>
  );
}

export function Textarea({ label, hint, error, optional, className, id, ...rest }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Wrap id={fid} label={label} hint={hint} error={error} optional={optional}>
      <textarea id={fid} className={cx(inputClass, "py-3 leading-snug", error ? "border-error" : "border-line", className)} aria-invalid={!!error || undefined} aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined} {...rest} />
    </Wrap>
  );
}

export function Select({ label, hint, error, optional, className, id, children, ...rest }: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Wrap id={fid} label={label} hint={hint} error={error} optional={optional}>
      <select id={fid} className={cx(inputClass, "appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 20 20%22 fill=%22none%22 stroke=%22%2314213A%22 stroke-width=%221.6%22><path d=%22m5 8 5 5 5-5%22/></svg>')] bg-[length:20px] bg-[right_12px_center] bg-no-repeat pr-10", error ? "border-error" : "border-line", className)} aria-invalid={!!error || undefined} {...rest}>
        {children}
      </select>
    </Wrap>
  );
}

/** A tone-matched message box: success, warning, error or plain info. */
export function Notice({ tone = "info", title, children, className }: { tone?: "info" | "success" | "warning" | "error"; title?: ReactNode; children?: ReactNode; className?: string }) {
  const tones = {
    info: "bg-white border-line text-ink",
    success: "bg-success-bg border-success/30 text-success",
    warning: "bg-warning-bg border-warning/30 text-warning",
    error: "bg-error-bg border-error/30 text-error",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cx("rounded-md border px-4 py-3 text-sm", tones[tone], className)}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={cx(title ? "mt-0.5" : "", "text-ink")}>{children}</div>}
    </div>
  );
}
