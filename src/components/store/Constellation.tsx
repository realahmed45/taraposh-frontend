import type { ReactNode } from "react";
import { STAR_PATH } from "@/components/brand-paths";
import { cx } from "@/lib/format";

/**
 * An unfinished constellation: a few stars joined by a fine line, with the last
 * star still missing. Used for empty, loading and not-found states, always with one clear next step.
 */
export function Unfinished({ className, night }: { className?: string; night?: boolean }) {
  const pts: [number, number][] = [
    [14, 62],
    [52, 34],
    [92, 48],
    [128, 18],
  ];
  const ghost: [number, number] = [168, 30];
  return (
    <svg viewBox="0 0 184 80" className={cx("h-20 w-46", className)} aria-hidden="true">
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--color-sona)" strokeWidth="1" strokeOpacity="0.7" className="draw-line" style={{ ["--len" as string]: 200 }} />
      <line x1={pts[3][0]} y1={pts[3][1]} x2={ghost[0]} y2={ghost[1]} stroke={night ? "rgba(255,255,255,.35)" : "var(--color-ink-muted)"} strokeOpacity="0.6" strokeWidth="1" strokeDasharray="2 4" />
      {pts.map(([x, y], i) => (
        <path key={i} d={STAR_PATH} fill="var(--color-sona)" transform={`translate(${x - 6} ${y - 6}) scale(0.5)`} />
      ))}
      <circle cx={ghost[0]} cy={ghost[1]} r="4.5" fill="none" stroke={night ? "rgba(255,255,255,.5)" : "var(--color-ink-muted)"} strokeDasharray="2 3" />
    </svg>
  );
}

export function EmptyState({ title, children, action, night }: { title: string; children?: ReactNode; action?: ReactNode; night?: boolean }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-14 text-center">
      <Unfinished night={night} />
      <h2 className="mt-5 text-2xl">{title}</h2>
      {children && <p className={cx("mt-2", night ? "text-white/75" : "text-ink-muted")}>{children}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/** Order progress: stages are stars on a line. Each lights up as the parcel moves. */
export function StarLine({ stages, current, problem }: { stages: string[]; current: number; problem?: string }) {
  const n = stages.length;
  return (
    <ol className="relative grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} aria-label="Order progress">
      {stages.map((label, i) => {
        const done = i <= current && !problem;
        const isCurrent = i === current && !problem;
        return (
          <li key={label} className="relative flex flex-col items-center text-center" aria-current={isCurrent ? "step" : undefined}>
            {i > 0 && (
              <span
                aria-hidden="true"
                className={cx("absolute top-[13px] right-1/2 h-px w-full", done ? "bg-sona" : "bg-white/25")}
              />
            )}
            <span className="relative z-10 grid size-7 place-items-center">
              {done ? (
                <svg viewBox="0 0 24 24" className={cx("text-sona", isCurrent ? "size-7" : "size-4")} aria-hidden="true">
                  <path d={STAR_PATH} fill="currentColor" />
                </svg>
              ) : (
                <span className="size-2 rounded-full border border-white/50 bg-raat" />
              )}
            </span>
            <span className={cx("mt-2 px-0.5 text-[11px] leading-tight sm:text-xs", done ? "text-white" : "text-white/55", isCurrent && "font-semibold")}>
              {label}
              <span className="sr-only">{done ? (isCurrent ? " (current stage)" : " (done)") : " (not yet)"}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
