"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { STAR_PATH } from "@/components/brand-paths";
import { Picture } from "@/components/Picture";
import { Button } from "@/components/ui/Button";
import { cx, rs } from "@/lib/format";
import type { Look } from "@/lib/types";
import { useBag } from "./Bag";

/**
 * The photograph with a point of light on each piece, joined by a fine line that
 * draws itself once. The frame always has the photo's own shape, so the points sit
 * exactly where the owner placed them.
 */
export function LookFrame({ look, priority, sizes, className }: { look: Look; priority?: boolean; sizes?: string; className?: string }) {
  const { add } = useBag();
  const [active, setActive] = useState<number | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const w = look.image?.width || 4;
  const h = look.image?.height || 5;
  const pts = look.points;

  useEffect(() => {
    if (active === null) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setActive(null);
    const onDown = (e: PointerEvent) => {
      if (frame.current && !frame.current.contains(e.target as Node)) setActive(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [active]);

  // Line length in the viewBox, so it draws at an even speed.
  const len = pts.slice(1).reduce((s, p, i) => s + Math.hypot((p.x - pts[i].x) * (w / h), p.y - pts[i].y), 0) * 1.05 + 1;
  const a = active !== null ? pts[active] : null;

  return (
    <div ref={frame} className={cx("relative overflow-hidden bg-raat", className)} style={{ aspectRatio: `${w} / ${h}` }}>
      {look.image && <Picture src={look.image.url} alt={look.image.alt || look.name} width={w} height={h} priority={priority} sizes={sizes ?? "(min-width: 1024px) 50vw, 100vw"} />}
      <svg viewBox={`0 0 ${(100 * w) / h} 100`} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true" preserveAspectRatio="none">
        {pts.length > 1 && (
          <polyline
            points={pts.map((p) => `${(p.x * w) / h},${p.y}`).join(" ")}
            fill="none"
            stroke="var(--color-sona)"
            strokeWidth="0.28"
            strokeLinejoin="round"
            className="draw-line"
            style={{ ["--len" as string]: len }}
          />
        )}
      </svg>
      {pts.map((p, i) => (
        <button
          key={`${p.variantId}-${i}`}
          type="button"
          onClick={() => setActive(active === i ? null : i)}
          aria-expanded={active === i}
          aria-label={`${p.product.title}, ${rs(p.price)}${p.available ? "" : ", sold out"}`}
          className="group absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full focus-visible:outline-sona"
          style={{ left: `${p.x}%`, top: `${p.y}%` }}
        >
          <span className={cx("absolute size-6 rounded-full bg-sona/25 transition-transform duration-300 group-hover:scale-150", active === i && "scale-150")} />
          <svg viewBox="0 0 24 24" className="star-in relative size-4 text-sona drop-shadow-[0_0_6px_rgba(200,150,62,0.9)]" style={{ animationDelay: `${0.5 + i * 0.3}s` }}>
            <path d={STAR_PATH} fill="currentColor" />
          </svg>
        </button>
      ))}
      {a && (
        <div
          role="group"
          aria-label={a.product.title}
          className="fade-in absolute z-10 w-[min(250px,calc(100%-24px))] rounded-md bg-white p-3 text-ink shadow-[0_12px_40px_rgba(20,33,58,0.35)]"
          style={{
            left: `clamp(12px, calc(${a.x}% - 125px), calc(100% - min(250px, 100% - 24px) - 12px))`,
            ...(a.y > 58 ? { bottom: `calc(${100 - a.y}% + 26px)` } : { top: `calc(${a.y}% + 26px)` }),
          }}
        >
          <div className="flex gap-3">
            <span className="block h-20 w-16 shrink-0 overflow-hidden rounded-sm bg-chaandi">{a.product.image && <Picture src={a.product.image.url} alt="" sizes="64px" />}</span>
            <div className="min-w-0">
              <p className="line-clamp-2 text-sm font-medium leading-snug">{a.product.title}</p>
              <p className="tnum mt-0.5 text-sm text-ink-muted">{a.available ? rs(a.price) : "Sold out"}</p>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            {a.available && (
              <Button
                size="sm"
                className="min-h-11 flex-1"
                onClick={(e) => {
                  add([{ variantId: a.variantId, qty: 1, lookId: look.id }], { from: e.currentTarget, value: a.price });
                  setActive(null);
                }}
              >
                Add to bag
              </Button>
            )}
            <Link href={`/product/${a.product.slug}`} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-md border border-raat/30 px-3 text-sm font-semibold hover:border-raat">
              View piece
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export function AddWholeLook({ look, variant = "primary", label = "Add the whole look" }: { look: Look; variant?: "primary" | "secondary"; label?: string }) {
  const { add } = useBag();
  const seen = new Set<string>();
  const available = look.points.filter((p) => p.available && !seen.has(p.variantId) && seen.add(p.variantId));
  const total = available.reduce((s, p) => s + p.price, 0);
  if (!available.length) return null;
  return (
    <Button variant={variant} size="lg" onClick={(e) => add(available.map((p) => ({ variantId: p.variantId, qty: 1, lookId: look.id })), { from: e.currentTarget, value: total })}>
      {label} <span className="tnum font-normal opacity-85">· {rs(total)}</span>
    </Button>
  );
}
