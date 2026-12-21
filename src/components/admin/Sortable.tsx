"use client";

import { useState } from "react";
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { cx } from "@/lib/format";

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = list.slice();
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it as T);
  return next;
}

/**
 * Drag to reorder, written by hand with pointer events so it works with a finger
 * and a mouse. The handle also takes arrow keys. Items reorder live while dragging.
 * `render` receives the handle to place wherever the row wants it.
 */
export function Sortable<T>({
  items,
  keyOf,
  onReorder,
  onDrop,
  render,
  className,
  itemClassName,
  label = "item",
}: {
  items: T[];
  keyOf: (item: T) => string;
  onReorder: (next: T[]) => void;
  /** Called once when a drag or a keyboard move ends: save the order here. */
  onDrop?: (next: T[]) => void;
  render: (item: T, index: number, handle: ReactNode) => ReactNode;
  className?: string;
  itemClassName?: string;
  label?: string;
}) {
  const [dragKey, setDragKey] = useState<string | null>(null);

  function onPointerDown(e: PointerEvent<HTMLButtonElement>, key: string) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragKey(key);
  }

  function onPointerMove(e: PointerEvent<HTMLButtonElement>) {
    if (!dragKey) return;
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-sort-key]");
    const overKey = under?.dataset.sortKey;
    if (!overKey || overKey === dragKey) return;
    const from = items.findIndex((i) => keyOf(i) === dragKey);
    const to = items.findIndex((i) => keyOf(i) === overKey);
    if (from < 0 || to < 0) return;
    onReorder(moveItem(items, from, to));
  }

  function end() {
    if (!dragKey) return;
    setDragKey(null);
    onDrop?.(items);
  }

  function onKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const d = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    const to = index + d;
    if (to < 0 || to >= items.length) return;
    const next = moveItem(items, index, to);
    onReorder(next);
    onDrop?.(next);
  }

  return (
    <ul className={className}>
      {items.map((item, index) => {
        const key = keyOf(item);
        const handle = (
          <button
            type="button"
            aria-label={`Move this ${label}. Drag, or use the arrow keys.`}
            onPointerDown={(e) => onPointerDown(e, key)}
            onPointerMove={onPointerMove}
            onPointerUp={end}
            onPointerCancel={end}
            onKeyDown={(e) => onKey(e, index)}
            className="grid size-11 shrink-0 cursor-grab touch-none place-items-center rounded-md text-ink-muted hover:bg-raat/5 active:cursor-grabbing"
          >
            <svg viewBox="0 0 20 20" className="size-5" fill="currentColor" aria-hidden="true">
              <circle cx="7" cy="5" r="1.5" />
              <circle cx="13" cy="5" r="1.5" />
              <circle cx="7" cy="10" r="1.5" />
              <circle cx="13" cy="10" r="1.5" />
              <circle cx="7" cy="15" r="1.5" />
              <circle cx="13" cy="15" r="1.5" />
            </svg>
          </button>
        );
        return (
          <li key={key} data-sort-key={key} className={cx(itemClassName, dragKey === key && "relative z-10 opacity-70 ring-2 ring-raat")}>
            {render(item, index, handle)}
          </li>
        );
      })}
    </ul>
  );
}
