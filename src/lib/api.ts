import "server-only";

/** Server-side reads from the backend. The browser never calls the backend directly. */
export const BACKEND = (process.env.BACKEND_URL ?? "http://localhost:4000").replace(/\/$/, "");

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

type Result<T> = { data: T; status: number } | { data: null; status: number; redirect?: string };

/**
 * GET from the backend. Returns null data on 404 or when the backend can't be reached,
 * so a page can show a designed empty state instead of crashing.
 */
export async function apiGet<T>(path: string, opts: { revalidate?: number | false; tags?: string[] } = {}): Promise<Result<T>> {
  try {
    const res = await fetch(`${BACKEND}/api${path}`, {
      next: { revalidate: opts.revalidate ?? 60, tags: opts.tags },
      redirect: "manual",
      headers: { accept: "application/json" },
    });
    if (res.status === 301) {
      const j = (await res.json().catch(() => null)) as { redirect?: string } | null;
      return { data: null, status: 301, redirect: j?.redirect };
    }
    if (!res.ok) return { data: null, status: res.status };
    return { data: (await res.json()) as T, status: res.status };
  } catch {
    return { data: null, status: 503 };
  }
}
