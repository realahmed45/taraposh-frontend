"use client";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { cx } from "@/lib/format";

/**
 * Modal built on the native <dialog>: focus is trapped, Esc closes, and the page
 * behind can't be reached. `side="right"` is the bag drawer; `side="bottom"` is a phone sheet.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  side = "center",
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  side?: "center" | "right" | "bottom";
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prev;
    };
  }, [open]);

  const pos = {
    center: cx("m-auto w-[calc(100%-24px)] rounded-lg fade-in", wide ? "max-w-3xl" : "max-w-lg", "max-h-[calc(100dvh-32px)]"),
    right: "ml-auto mr-0 my-0 h-dvh max-h-dvh w-full max-w-[440px] drawer-in",
    bottom: "mt-auto mb-0 mx-auto w-full max-w-xl max-h-[88dvh] rounded-t-lg sheet-in sm:m-auto sm:rounded-lg",
  }[side];

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cx("bg-white p-0 text-ink shadow-[0_20px_60px_rgba(20,33,58,0.28)] backdrop:bg-raat/55 open:flex open:flex-col", pos)}
    >
      {open && (
        <>
          <header className="flex shrink-0 items-center justify-between gap-4 border-b border-line px-5 py-3.5">
            <h2 className="text-xl">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 grid size-11 place-items-center rounded-full hover:bg-raat/5">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
          {footer && <footer className="shrink-0 border-t border-line px-5 py-4">{footer}</footer>}
        </>
      )}
    </dialog>
  );
}
