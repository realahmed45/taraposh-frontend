"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, call, errorMessage } from "@/lib/client";

interface LoadState<T> {
  key: string;
  data: T | null;
  error: string | null;
}

/**
 * Load JSON from the admin API. `path` null = don't load yet.
 * `loading` is true until the current path has answered; `data` keeps the last
 * good answer while a reload is in flight, so lists don't flash empty.
 */
export function useLoad<T>(path: string | null) {
  const [tick, setTick] = useState(0);
  const key = `${path ?? ""}#${tick}`;
  const [state, setState] = useState<LoadState<T>>({ key: "", data: null, error: null });

  useEffect(() => {
    if (path === null) return;
    const ctl = new AbortController();
    call<T>(path, { signal: ctl.signal })
      .then((data) => setState({ key, data, error: null }))
      .catch((e: unknown) => {
        if ((e as Error)?.name === "AbortError") return;
        if (e instanceof ApiError && e.status === 401) {
          // Signed out somewhere else: back to sign-in, then return here.
          window.location.href = `/admin/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
          return;
        }
        setState((s) => ({ key, data: s.data, error: errorMessage(e) }));
      });
    return () => ctl.abort();
  }, [path, key]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((fn: (d: T) => T) => setState((s) => (s.data === null ? s : { ...s, data: fn(s.data) })), []);
  const settled = state.key === key;
  // After a reload we keep showing the old data; after a path change we don't.
  const samePath = state.key.split("#")[0] === (path ?? "");
  return {
    data: samePath ? state.data : null,
    error: settled ? state.error : null,
    loading: path !== null && !settled,
    reload,
    setData,
  };
}

/**
 * Run one save at a time: `busy` names the action in flight (for the button's
 * loading state), `fields` holds per-field errors from the API.
 */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);

  const run = useCallback(async <R,>(name: string, fn: () => Promise<R>): Promise<R | undefined> => {
    if (lock.current) return undefined;
    lock.current = true;
    setBusy(name);
    setFields({});
    setError(null);
    try {
      return await fn();
    } catch (e) {
      if (e instanceof ApiError) setFields(e.fields ?? {});
      setError(errorMessage(e));
      return undefined;
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }, []);

  const clear = useCallback(() => {
    setFields({});
    setError(null);
  }, []);

  return { busy, fields, error, run, clear };
}

/** Build a query string, skipping empty values. */
export function qs(params: Record<string, string | number | boolean | null | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "" && v !== false) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** A value that follows `value` after a pause: for search-as-you-type. */
export function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Whole rupees / whole numbers from a text box. Empty or invalid = null. */
export function toInt(s: string): number | null {
  const t = s.replace(/[,\s]/g, "");
  if (!/^-?\d+$/.test(t)) return null;
  return Number(t);
}

/** Pakistan-time day (YYYY-MM-DD) to the UTC instant it starts or ends. */
export function pkDayToIso(day: string, end = false) {
  return new Date(`${day}T${end ? "23:59:59.999" : "00:00:00.000"}+05:00`).toISOString();
}

/** Today's date in Pakistan as YYYY-MM-DD, optionally shifted by days. */
export function pkToday(shiftDays = 0) {
  const t = new Date(Date.now() + 5 * 3600_000 + shiftDays * 86400_000);
  return t.toISOString().slice(0, 10);
}

/** ISO instant to the value a <input type="datetime-local"> wants, in Pakistan time. */
export function isoToPkLocal(iso: string | null | undefined) {
  if (!iso) return "";
  const t = new Date(new Date(iso).getTime() + 5 * 3600_000);
  return Number.isNaN(t.getTime()) ? "" : t.toISOString().slice(0, 16);
}

/** The reverse: a datetime-local value typed in Pakistan time to an ISO instant (or null). */
export function pkLocalToIso(local: string) {
  if (!local) return null;
  const d = new Date(`${local}:00+05:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
