"use client";

export class ApiError extends Error {
  code: string;
  status: number;
  fields: Record<string, string>;
  details: unknown;
  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.details = details;
  }
}

let csrfToken = "";
export function setCsrfToken(t: string) {
  csrfToken = t;
}

const OFFLINE = "We couldn't reach the shop. Check your connection and try again.";

/** Browser calls go to /api on this site, which forwards to the backend. */
export async function call<T = unknown>(path: string, opts: { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal } = {}): Promise<T> {
  const method = opts.method ?? (opts.body !== undefined || opts.form ? "POST" : "GET");
  const headers: Record<string, string> = { accept: "application/json" };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (csrfToken && method !== "GET") headers["x-csrf-token"] = csrfToken;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      credentials: "same-origin",
      signal: opts.signal,
      cache: "no-store",
    });
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new ApiError(0, "offline", OFFLINE);
  }
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const err = (json as { error?: { code?: string; message?: string; fields?: Record<string, string>; details?: unknown } } | null)?.error;
    throw new ApiError(
      res.status,
      err?.code ?? "error",
      err?.message ?? (res.status >= 500 ? "Something went wrong on our side. Please try again in a moment." : "That didn't work. Please try again."),
      err?.fields ?? {},
      err?.details,
    );
  }
  return json as T;
}

export function errorMessage(e: unknown) {
  return e instanceof Error && e.message ? e.message : "That didn't work. Please try again.";
}
