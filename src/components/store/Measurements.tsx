"use client";

import Link from "next/link";
import { cx } from "@/lib/format";
import { FINGERS, MEASURE_MAX, MEASURE_MIN, parseWidth } from "@/lib/measurements";

/** A simple drawing: where on the nail to measure. */
function Guide() {
  return (
    <svg viewBox="0 0 220 120" className="h-auto w-full max-w-[260px] text-raat" role="img" aria-label="A hand, and one nail with an arrow across its widest part from side to side">
      {/* hand */}
      <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
        <rect x="24" y="64" width="60" height="50" rx="16" />
        <rect x="12" y="50" width="14" height="42" rx="7" transform="rotate(-32 19 86)" />
        <rect x="27" y="20" width="13" height="56" rx="6.5" />
        <rect x="42" y="10" width="13" height="66" rx="6.5" />
        <rect x="57" y="17" width="13" height="59" rx="6.5" />
        <rect x="72" y="32" width="11" height="44" rx="5.5" />
      </g>
      <g className="text-sona" fill="currentColor">
        <rect x="4.5" y="46" width="9" height="11" rx="4" transform="rotate(-32 19 86)" />
        <rect x="29.5" y="22" width="8" height="11" rx="4" />
        <rect x="44.5" y="12" width="8" height="11" rx="4" />
        <rect x="59.5" y="19" width="8" height="11" rx="4" />
        <rect x="74" y="34" width="7" height="10" rx="3.5" />
      </g>
      {/* one fingertip, close up */}
      <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M128 116V52a30 30 0 0 1 60 0v64" />
      </g>
      <path d="M138 78V54a20 20 0 0 1 40 0v24a6 6 0 0 1-6 6h-28a6 6 0 0 1-6-6Z" className="text-sona" fill="currentColor" opacity=".35" />
      <path d="M138 78V54a20 20 0 0 1 40 0v24a6 6 0 0 1-6 6h-28a6 6 0 0 1-6-6Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none">
        <path d="M140 64h36" />
        <path d="m145 59-5 5 5 5M171 59l5 5-5 5" />
      </g>
      <text x="158" y="103" textAnchor="middle" fontSize="11" fill="currentColor">
        width, mm
      </text>
    </svg>
  );
}

/**
 * Ten number inputs: left hand thumb to little finger, then right hand.
 * `values` are the typed texts; the parent turns them into numbers when adding to the bag.
 */
export function MeasurementFields({
  values,
  onChange,
  showErrors,
  remember,
  onRemember,
  prefilled,
}: {
  values: string[];
  onChange: (index: number, text: string) => void;
  showErrors: boolean;
  remember: boolean;
  onRemember: (on: boolean) => void;
  prefilled: boolean;
}) {
  const bad = (i: number) => showErrors && parseWidth(values[i] ?? "") === null;
  const anyBad = values.some((_, i) => bad(i));
  return (
    <div className="mt-4 rounded-md border border-line bg-white p-4" id="measurements">
      <div className="flex flex-wrap items-center gap-4">
        <Guide />
        <p className="min-w-40 flex-1 text-sm text-ink-muted">
          Measure each nail across its widest part, side to side, in millimetres.{" "}
          <Link href="/p/size-guide" className="font-medium text-ink underline underline-offset-4">
            How to measure
          </Link>
        </p>
      </div>
      {prefilled && <p className="mt-3 text-sm text-ink-muted">Filled in from the measurements saved on this device. Check they are still right.</p>}
      {(["Left", "Right"] as const).map((hand, h) => (
        <fieldset key={hand} className="mt-4">
          <legend className="mb-2 text-sm font-semibold">{hand} hand, width in mm</legend>
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {FINGERS.map((finger, f) => {
              const i = h * 5 + f;
              const id = `measure-${i}`;
              return (
                <div key={finger}>
                  <label htmlFor={id} className="mb-1 block text-center text-xs text-ink-muted">
                    <span className="sr-only">{hand} </span>
                    {finger}
                  </label>
                  <input
                    id={id}
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    maxLength={4}
                    value={values[i] ?? ""}
                    onChange={(e) => onChange(i, e.target.value)}
                    aria-invalid={bad(i) || undefined}
                    aria-describedby={anyBad ? "measure-err" : undefined}
                    className={cx(
                      "tnum block min-h-11 w-full rounded-md border bg-white px-1 text-center text-base focus:border-raat focus:outline-none focus:ring-2 focus:ring-raat/15",
                      bad(i) ? "border-error" : "border-line",
                    )}
                  />
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}
      {anyBad && (
        <p id="measure-err" role="alert" className="mt-3 text-sm text-error">
          Fill in all ten widths. Each is a number from {MEASURE_MIN} to {MEASURE_MAX} mm, like 11 or 11.5.
        </p>
      )}
      <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" checked={remember} onChange={(e) => onRemember(e.target.checked)} className="size-5 accent-raat" />
        Save my measurements on this device for next time
      </label>
    </div>
  );
}
