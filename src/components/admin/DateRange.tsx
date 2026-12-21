"use client";

import { useState } from "react";
import { Input } from "@/components/ui/Field";
import { pkDayToIso, pkToday, qs } from "@/lib/admin/hooks";
import { Chips } from "./ui";

export interface Range {
  preset: "7" | "30" | "90" | "custom";
  from: string; // YYYY-MM-DD, Pakistan time
  to: string;
}

export function defaultRange(): Range {
  return { preset: "30", from: pkToday(-29), to: pkToday() };
}

/** `?from=…&to=…` for the dashboard and reports endpoints. */
export function rangeQuery(r: Range) {
  if (!r.from || !r.to || r.from > r.to) return qs({});
  return qs({ from: pkDayToIso(r.from), to: pkDayToIso(r.to, true) });
}

/** Last 7 / 30 / 90 days, or any two dates. Dates are Pakistan days. */
export function DateRange({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  const [custom, setCustom] = useState(value.preset === "custom");
  return (
    <div className="space-y-3">
      <Chips
        label="Dates"
        value={value.preset}
        onChange={(p) => {
          if (p === "custom") {
            setCustom(true);
            onChange({ ...value, preset: "custom" });
          } else {
            setCustom(false);
            onChange({ preset: p, from: pkToday(-(Number(p) - 1)), to: pkToday() });
          }
        }}
        options={[
          { value: "7", label: "Last 7 days" },
          { value: "30", label: "Last 30 days" },
          { value: "90", label: "Last 90 days" },
          { value: "custom", label: "Choose dates" },
        ]}
      />
      {custom && (
        <div className="grid max-w-md grid-cols-2 gap-3">
          <Input label="From" type="date" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, preset: "custom", from: e.target.value })} />
          <Input label="To" type="date" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, preset: "custom", to: e.target.value })} error={value.from && value.to && value.from > value.to ? "Must be after the first date." : null} />
        </div>
      )}
    </div>
  );
}
