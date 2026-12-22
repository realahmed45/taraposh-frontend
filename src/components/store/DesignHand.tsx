import { STAR_PATH } from "@/components/brand-paths";
import { cx } from "@/lib/format";

/** Fingertip centre x and top y for each nail, thumb to little finger. */
const FINGERS: { x: number; top: number; w: number; bottom: number }[] = [
  { x: 41, top: 104, w: 22, bottom: 168 }, // thumb (drawn rotated)
  { x: 66, top: 44, w: 20, bottom: 132 },
  { x: 90, top: 26, w: 20, bottom: 132 },
  { x: 114, top: 38, w: 20, bottom: 132 },
  { x: 137, top: 64, w: 18, bottom: 132 },
];
const THUMB_TURN = "rotate(-34 41 160)";

/** An almond nail sitting on a fingertip. */
function nail(x: number, top: number, w: number) {
  const h = w / 2 - 3.5;
  return `M${x - h} ${top + 22}V${top + 12}Q${x - h} ${top + 4} ${x} ${top + 3}Q${x + h} ${top + 4} ${x + h} ${top + 12}V${top + 22}Q${x} ${top + 25} ${x - h} ${top + 22}Z`;
}

/**
 * A drawn hand whose nails light up one by one: `lit` of the five are gold,
 * each with a small star above it. Used by the Design your own steps.
 */
export function DesignHand({ lit, className, label }: { lit: number; className?: string; label?: string }) {
  return (
    <svg viewBox="-8 0 170 206" className={cx("h-auto text-raat", className)} role="img" aria-label={label ?? `${lit} of five nails lit`}>
      <g fill="var(--color-white)" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
        {FINGERS.map((f, i) => (
          <rect key={i} x={f.x - f.w / 2} y={f.top} width={f.w} height={f.bottom - f.top} rx={f.w / 2} transform={i === 0 ? THUMB_TURN : undefined} />
        ))}
        <path d="M54 118Q54 112 60 112H142Q148 112 148 118V168Q148 198 118 198H84Q54 198 54 168Z" />
      </g>
      {/* hide the rounded finger ends inside the palm */}
      <rect x="55.2" y="113.5" width="91.8" height="30" fill="var(--color-white)" />
      {FINGERS.map((f, i) => {
        const on = i < lit;
        return (
          <g key={i} transform={i === 0 ? THUMB_TURN : undefined}>
            <path
              d={nail(f.x, f.top, f.w)}
              fill={on ? "var(--color-sona)" : "var(--color-chaandi)"}
              stroke={on ? "var(--color-sona)" : "currentColor"}
              strokeWidth="1.2"
              strokeOpacity={on ? 1 : 0.45}
              style={{ transition: "fill 400ms var(--ease-soft), stroke 400ms var(--ease-soft)" }}
            />
            {on && <path d={STAR_PATH} fill="var(--color-sona)" transform={`translate(${f.x - 5} ${f.top - 14}) scale(0.42)`} className="fade-in" />}
          </g>
        );
      })}
    </svg>
  );
}
