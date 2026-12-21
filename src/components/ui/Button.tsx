import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/format";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "night";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-md font-semibold select-none transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.985] disabled:opacity-55 disabled:active:scale-100 text-center";
const variants: Record<Variant, string> = {
  primary: "bg-rani text-white hover:bg-rani-pressed active:bg-rani-pressed",
  secondary: "border border-raat/30 bg-white text-raat hover:border-raat active:bg-chaandi",
  ghost: "text-raat hover:bg-raat/5 active:bg-raat/10",
  danger: "border border-error/40 bg-white text-error hover:bg-error-bg active:bg-error-bg",
  night: "bg-raat text-white hover:bg-raat/90 active:bg-raat/80",
};
const sizes: Record<Size, string> = {
  sm: "min-h-9 px-3 text-sm",
  md: "min-h-11 px-5 text-[15px]",
  lg: "min-h-13 px-7 text-base",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", full = false) {
  return cx(base, variants[variant], sizes[size], full && "w-full");
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cx("size-4 animate-[spin_0.8s_linear_infinite]", className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  full?: boolean;
  loading?: boolean;
  /** Shown instead of children while loading, e.g. "Placing order…" */
  loadingText?: string;
}

export function Button({ variant = "primary", size = "md", full, loading, loadingText, className, children, disabled, type = "button", ...rest }: Props) {
  return (
    <button type={type} className={cx(buttonClass(variant, size, full), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <Spinner />}
      {loading && loadingText ? loadingText : children}
    </button>
  );
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  full,
  className,
  children,
  external,
  ...rest
}: { href: string; variant?: Variant; size?: Size; full?: boolean; className?: string; children: ReactNode; external?: boolean; prefetch?: boolean; "aria-label"?: string }) {
  const cls = cx(buttonClass(variant, size, full), className);
  if (external || /^(https?:|tel:|mailto:)/.test(href)) {
    return (
      <a href={href} className={cls} target={href.startsWith("http") ? "_blank" : undefined} rel={href.startsWith("http") ? "noopener noreferrer" : undefined} aria-label={rest["aria-label"]}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={cls} {...rest}>
      {children}
    </Link>
  );
}
