"use client";

import { useId, useMemo, useRef, useState } from "react";
import { cx } from "@/lib/format";
import type { City } from "@/lib/types";

/** Searchable city list (an accessible combobox). Only cities the owner has switched on. */
export function CityPicker({ cities, value, onChange, error }: { cities: City[]; value: string; onChange: (id: string) => void; error?: string | null }) {
  const id = useId();
  const selected = cities.find((c) => c.id === value);
  const [text, setText] = useState(selected?.name ?? "");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setText(selected?.name ?? "");
  }

  const matches = useMemo(() => {
    const t = text.trim().toLowerCase();
    if (!t || (selected && selected.name.toLowerCase() === t)) return cities;
    const starts = cities.filter((c) => c.name.toLowerCase().startsWith(t));
    const has = cities.filter((c) => !c.name.toLowerCase().startsWith(t) && c.name.toLowerCase().includes(t));
    return [...starts, ...has];
  }, [text, cities, selected]);

  const choose = (c: City) => {
    onChange(c.id);
    setText(c.name);
    setOpen(false);
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        City
      </label>
      <input
        id={id}
        ref={input}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[hi] ? `${id}-o-${matches[hi].id}` : undefined}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        autoComplete="off"
        placeholder="Start typing your city"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setHi(0);
          if (value) onChange("");
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setTimeout(() => setOpen(false), 120);
          const exact = cities.find((c) => c.name.toLowerCase() === text.trim().toLowerCase());
          if (exact && exact.id !== value) choose(exact);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setHi((h) => Math.min(matches.length - 1, h + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHi((h) => Math.max(0, h - 1));
          } else if (e.key === "Enter" && open && matches[hi]) {
            e.preventDefault();
            choose(matches[hi]);
          } else if (e.key === "Escape") setOpen(false);
        }}
        className={cx("block min-h-12 w-full rounded-md border bg-white px-3.5 text-base focus:border-raat focus:outline-none focus:ring-2 focus:ring-raat/15", error ? "border-error" : "border-line")}
      />
      {open && (
        <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-md border border-line bg-white py-1 shadow-lg">
          {matches.length === 0 && <li className="px-3.5 py-3 text-sm text-ink-muted">We don&apos;t deliver there yet. Message us and we&apos;ll try to help.</li>}
          {matches.map((c, i) => (
            <li
              key={c.id}
              id={`${id}-o-${c.id}`}
              role="option"
              aria-selected={c.id === value}
              onPointerDown={(e) => {
                e.preventDefault();
                choose(c);
              }}
              onPointerEnter={() => setHi(i)}
              className={cx("flex min-h-11 cursor-pointer items-center justify-between px-3.5 text-[15px]", i === hi && "bg-chaandi")}
            >
              <span>{c.name}</span>
              <span className="text-xs text-ink-muted">{c.province}</span>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p id={`${id}-err`} role="alert" className="mt-1.5 text-sm text-error">
          {error}
        </p>
      )}
    </div>
  );
}
