"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { call } from "@/lib/client";
import type { Quote } from "@/lib/types";
import { isMeasurements, lineKey } from "@/lib/measurements";
import { track } from "@/lib/tracking";

export interface BagItem {
  variantId: string;
  qty: number;
  lookId?: string | null;
  /** Ten widths in mm, for the "send my measurements" size. Part of the line's identity. */
  measurements?: number[] | null;
}

/** Two lines of one variant with different measurements are different lines. */
export const bagKey = (i: BagItem) => lineKey(i.variantId, i.measurements);

interface BagState {
  items: BagItem[];
  count: number;
  ready: boolean;
  quote: Quote | null;
  quoting: boolean;
  quoteError: string | null;
  couponCode: string;
  open: boolean;
  setOpen: (o: boolean) => void;
  add: (items: BagItem[], opts?: { open?: boolean; value?: number; from?: HTMLElement | null }) => void;
  /** key: the line's key (bagKey, or key on a quote line). */
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  replace: (items: BagItem[]) => void;
  setCoupon: (code: string) => void;
  refresh: () => void;
}

const Ctx = createContext<BagState | null>(null);
const KEY = "ds_bag_v1";
const COUPON_KEY = "ds_coupon";
const MAX_QTY = 20;

export function useBag() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useBag must be used inside BagProvider");
  return c;
}

function valid(x: unknown): x is BagItem {
  const i = x as BagItem;
  return !!i && typeof i.variantId === "string" && /^[a-f0-9]{24}$/.test(i.variantId) && Number.isInteger(i.qty) && i.qty > 0 && (i.measurements == null || isMeasurements(i.measurements));
}

/** A point of light travels from the tapped button to the bag. */
function flyStar(from: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const target = document.querySelector<HTMLElement>("[data-bag-target]");
  if (!target) return;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const dot = document.createElement("span");
  dot.setAttribute("aria-hidden", "true");
  dot.style.cssText = `position:fixed;z-index:80;left:${a.left + a.width / 2 - 6}px;top:${a.top + a.height / 2 - 6}px;width:12px;height:12px;border-radius:50%;background:var(--color-sona);box-shadow:0 0 14px 3px rgba(200,150,62,.65);pointer-events:none`;
  document.body.appendChild(dot);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  dot
    .animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${dx * 0.55}px, ${dy * 0.25 - 50}px) scale(1.15)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.4)`, opacity: 0.2 },
      ],
      { duration: 650, easing: "cubic-bezier(.22,.61,.36,1)" },
    )
    .finished.finally(() => dot.remove());
}

export function BagProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<BagItem[]>([]);
  const [ready, setReady] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);
  const seq = useRef(0);

  // Load once, and stay in step with other tabs.
  useEffect(() => {
    const load = () => {
      try {
        const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
        setItems(Array.isArray(raw) ? raw.filter(valid).slice(0, 30) : []);
        setCouponCode(localStorage.getItem(COUPON_KEY) ?? "");
      } catch {
        setItems([]);
      }
      setReady(true);
    };
    load();
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY || e.key === COUPON_KEY) load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const save = useCallback((next: BagItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage full or blocked: the bag still works for this visit */
    }
  }, []);

  // Prices and stock always come from the server, never from what the browser remembers.
  useEffect(() => {
    if (!ready) return;
    if (!items.length) {
      setQuote(null);
      setQuoteError(null);
      return;
    }
    const mine = ++seq.current;
    setQuoting(true);
    const t = setTimeout(() => {
      call<Quote>("/cart/quote", { body: { items, couponCode: couponCode || null } })
        .then((q) => {
          if (mine !== seq.current) return;
          setQuote(q);
          setQuoteError(null);
        })
        .catch((e: Error) => {
          if (mine === seq.current) setQuoteError(e.message);
        })
        .finally(() => {
          if (mine === seq.current) setQuoting(false);
        });
    }, 120);
    return () => clearTimeout(t);
  }, [items, couponCode, ready, tick]);

  const value = useMemo<BagState>(() => {
    const add: BagState["add"] = (adding, opts) => {
      const next = [...items];
      for (const a of adding) {
        const i = next.findIndex((x) => bagKey(x) === bagKey(a));
        if (i > -1) next[i] = { ...next[i], qty: Math.min(MAX_QTY, next[i].qty + a.qty), lookId: next[i].lookId ?? a.lookId ?? null };
        else next.push({ variantId: a.variantId, qty: Math.min(MAX_QTY, a.qty), lookId: a.lookId ?? null, ...(isMeasurements(a.measurements) ? { measurements: a.measurements } : {}) });
      }
      save(next.slice(0, 30));
      if (opts?.from) flyStar(opts.from);
      track("AddToCart", { value: opts?.value, contentIds: adding.map((a) => a.variantId) });
      if (opts?.open !== false) setTimeout(() => setOpen(true), opts?.from ? 450 : 0);
    };
    return {
      items,
      count: items.reduce((n, i) => n + i.qty, 0),
      ready,
      quote,
      quoting,
      quoteError,
      couponCode,
      open,
      setOpen,
      add,
      setQty: (key, qty) => save(qty <= 0 ? items.filter((i) => bagKey(i) !== key) : items.map((i) => (bagKey(i) === key ? { ...i, qty: Math.min(MAX_QTY, qty) } : i))),
      remove: (key) => save(items.filter((i) => bagKey(i) !== key)),
      clear: () => {
        save([]);
        setCouponCode("");
        try {
          localStorage.removeItem(COUPON_KEY);
        } catch {
          /* ignore */
        }
      },
      replace: (next) => save(next.filter(valid).slice(0, 30)),
      setCoupon: (code) => {
        setCouponCode(code);
        try {
          if (code) localStorage.setItem(COUPON_KEY, code);
          else localStorage.removeItem(COUPON_KEY);
        } catch {
          /* ignore */
        }
      },
      refresh: () => setTick((t) => t + 1),
    };
  }, [items, ready, quote, quoting, quoteError, couponCode, open, save]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
