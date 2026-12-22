import { FINGERS, isMeasurements } from "@/lib/measurements";
import type { OrderItem } from "@/lib/admin/types";

/**
 * Ten widths in mm, by hand and finger. Used on the order page and the packing slip.
 * Built from spans so it can sit inside a label or a table cell.
 */
export function MeasurementsTable({ m, title = "Customer's measurements (width, mm)" }: { m: number[]; title?: string }) {
  return (
    <span className="tnum mt-1.5 block text-sm" role="group" aria-label={title}>
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-muted">{title}</span>
      <span className="inline-grid grid-cols-[auto_repeat(5,minmax(2.75rem,auto))] items-center">
        <span />
        {FINGERS.map((f) => (
          <span key={f} aria-hidden="true" className="px-1 pb-0.5 text-center text-xs text-ink-muted">
            {f}
          </span>
        ))}
        {(["Left", "Right"] as const).flatMap((hand, h) => [
          <span key={hand} aria-hidden="true" className="pr-2 text-xs text-ink-muted">
            {hand}
          </span>,
          ...m.slice(h * 5, h * 5 + 5).map((x, i) => (
            <span key={`${hand}${i}`} className="-ml-px -mt-px border border-line px-1 py-0.5 text-center font-semibold text-ink">
              <span className="sr-only">
                {hand} {FINGERS[i].toLowerCase()}{" "}
              </span>
              {x}
            </span>
          )),
        ])}
      </span>
    </span>
  );
}

/** What the maker needs to know about one ordered item: made to order, and any measurements. */
export function ItemNotes({ item }: { item: OrderItem }) {
  const m = isMeasurements(item.measurements) ? item.measurements : null;
  if (!item.madeToOrder && !m) return null;
  return (
    <span className="block">
      {item.madeToOrder && (
        <span className="block text-sm font-semibold text-ink">
          Made to order{item.makingDays ? `: ${item.makingDays} ${item.makingDays === 1 ? "day" : "days"} to make` : ""}
          {item.makingDay ? `, ordered ${item.makingDay.split("-").reverse().join("/")}` : ""}
        </span>
      )}
      {m && <MeasurementsTable m={m} />}
    </span>
  );
}
