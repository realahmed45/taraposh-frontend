"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Notice as NoticeBox } from "@/components/ui/Field";
import { call, errorMessage } from "@/lib/client";
import { cx, safePath, timeAgo } from "@/lib/format";

export interface AdminNotice {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string;
  orderId: string | null;
  read: boolean;
  createdAt: string;
}

interface NoticesValue {
  unread: number;
  items: AdminNotice[];
  error: string | null;
  loaded: boolean;
  /** Mark some (or, with no ids, all) notices read. */
  markRead: (ids?: string[]) => Promise<void>;
  /** Open a notice: mark it read and go to its link. */
  open: (n: AdminNotice) => void;
}

const Ctx = createContext<NoticesValue>({ unread: 0, items: [], error: null, loaded: false, markRead: async () => {}, open: () => {} });

export function useNotices() {
  return useContext(Ctx);
}

const POLL_MS = 30_000;

/**
 * The backup order notification. The server saves a notice with every new order,
 * even when email and Telegram fail; this checks for them every 30 seconds and
 * whenever the window comes back into view, and raises a banner for a new order.
 */
export function NoticesProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<{ unread: number; items: AdminNotice[]; error: string | null; loaded: boolean }>({ unread: 0, items: [], error: null, loaded: false });
  const [fresh, setFresh] = useState<AdminNotice[]>([]);
  const seen = useRef<Set<string> | null>(null);

  const check = useCallback(async () => {
    try {
      const r = await call<{ unread: number; items: AdminNotice[] }>("/admin/notices");
      const first = seen.current === null;
      const known = seen.current ?? new Set<string>();
      const news = first ? [] : r.items.filter((n) => !n.read && n.kind === "new_order" && !known.has(n.id));
      for (const n of r.items) known.add(n.id);
      seen.current = known;
      setState({ unread: r.unread, items: r.items, error: null, loaded: true });
      if (news.length) {
        setFresh((f) => [...news, ...f].slice(0, 3));
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          for (const n of news) {
            try {
              const note = new Notification(n.title, { body: n.body, tag: n.id, icon: "/icons/icon-192.png" });
              note.onclick = () => {
                window.focus();
                window.location.href = safePath(n.link, "/admin/orders");
              };
            } catch {
              /* some phones only allow notifications from a service worker */
            }
          }
        }
      }
    } catch (e) {
      setState((s) => ({ ...s, error: errorMessage(e), loaded: true }));
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void check(), 0);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, POLL_MS);
    const onFocus = () => void check();
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [check]);

  const markRead = useCallback(async (ids?: string[]) => {
    const r = await call<{ ok: boolean; unread: number }>("/admin/notices/read", { method: "POST", body: ids ? { ids } : {} });
    setState((s) => ({ ...s, unread: r.unread, items: s.items.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)) }));
    setFresh((f) => (ids ? f.filter((n) => !ids.includes(n.id)) : []));
  }, []);

  const open = useCallback(
    (n: AdminNotice) => {
      setFresh((f) => f.filter((x) => x.id !== n.id));
      if (!n.read) void markRead([n.id]).catch(() => undefined);
      router.push(safePath(n.link, "/admin/orders"));
    },
    [markRead, router],
  );

  return (
    <Ctx.Provider value={{ ...state, markRead, open }}>
      {fresh.length > 0 && (
        <div className="no-print fixed inset-x-0 top-0 z-40 flex flex-col items-center gap-2 px-3 pt-3" aria-live="assertive">
          {fresh.map((n) => (
            <div key={n.id} role="alert" className="fade-in flex w-full max-w-lg items-center gap-3 rounded-lg bg-raat px-4 py-3 text-white shadow-[0_12px_40px_rgba(20,33,58,0.35)]">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{n.title}</p>
                {n.body && <p className="truncate text-sm text-white/80">{n.body}</p>}
              </div>
              <Button size="md" onClick={() => open(n)}>
                Open
              </Button>
              <button type="button" aria-label="Hide this alert" onClick={() => setFresh((f) => f.filter((x) => x.id !== n.id))} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}
      {children}
    </Ctx.Provider>
  );
}

type Permission = "default" | "granted" | "denied" | "unsupported";

/** The bell in the top bar, with the panel of notices. */
export function NoticesBell({ className }: { className?: string }) {
  const { unread, items, error, loaded, markRead, open } = useNotices();
  const [show, setShow] = useState(false);
  const [marking, setMarking] = useState(false);
  const [markError, setMarkError] = useState<string | null>(null);
  const [permission, setPermission] = useState<Permission>(() => (typeof Notification === "undefined" ? "unsupported" : Notification.permission));

  async function allRead() {
    setMarking(true);
    setMarkError(null);
    try {
      await markRead();
    } catch (e) {
      setMarkError(errorMessage(e));
    } finally {
      setMarking(false);
    }
  }

  async function turnOn() {
    try {
      setPermission(await Notification.requestPermission());
    } catch {
      setPermission("denied");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShow(true)}
        aria-label={unread ? `Notices, ${unread} unread` : "Notices"}
        className={cx("relative grid size-11 place-items-center rounded-full text-raat hover:bg-raat/5", className)}
      >
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15l1.5-2ZM10 20.5a2 2 0 0 0 4 0" />
        </svg>
        {unread > 0 && (
          <span className="tnum absolute right-0.5 top-0.5 grid min-w-5 place-items-center rounded-full bg-rani px-1 text-[11px] font-bold leading-5 text-white" aria-hidden="true">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      <Dialog
        open={show}
        onClose={() => setShow(false)}
        title="Notices"
        side="right"
        footer={
          <Button variant="secondary" full disabled={unread === 0} loading={marking} onClick={() => void allRead()}>
            Mark all read
          </Button>
        }
      >
        <div className="space-y-3">
          {permission === "default" && (
            <NoticeBox title="Get an alert on this device">
              <p>We can show a notification here when a new order arrives, while the admin is open.</p>
              <Button variant="secondary" className="mt-3" onClick={() => void turnOn()}>
                Turn on alerts on this device
              </Button>
            </NoticeBox>
          )}
          {permission === "granted" && <p className="text-sm text-success">Alerts are on for this device.</p>}
          {permission === "denied" && <p className="text-sm text-ink-muted">Alerts are blocked in this browser. Allow notifications for this site in the browser settings to turn them on.</p>}
          {(error || markError) && <NoticeBox tone="error">{markError ?? error}</NoticeBox>}
          {!loaded ? (
            <p role="status" className="py-6 text-center text-ink-muted">
              Loading notices…
            </p>
          ) : items.length === 0 ? (
            <p className="py-6 text-center text-ink-muted">Every new order leaves a notice here, even if the email or Telegram alert fails.</p>
          ) : (
            <ul className="-mx-5 divide-y divide-line border-y border-line">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setShow(false);
                      open(n);
                    }}
                    className={cx("flex min-h-16 w-full items-start gap-3 px-5 py-3 text-left hover:bg-chaandi/60", !n.read && "bg-chaandi/40")}
                  >
                    <span className={cx("mt-2 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-rani")} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className={cx("block", !n.read && "font-semibold")}>
                        {n.title}
                        {!n.read && <span className="sr-only"> (unread)</span>}
                      </span>
                      {n.body && <span className="block text-sm text-ink-muted">{n.body}</span>}
                      <span className="block text-xs text-ink-muted">{timeAgo(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Dialog>
    </>
  );
}
