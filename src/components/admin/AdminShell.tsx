"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Star, Wordmark } from "@/components/Logo";
import { Button, Spinner } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Field";
import { ToastProvider } from "@/components/ui/Toast";
import { ApiError, call, errorMessage } from "@/lib/client";
import { cx } from "@/lib/format";
import { AdminContext, rememberCsrf } from "@/lib/admin/session";
import type { AdminUser } from "@/lib/admin/session";
import { GROUPS, PRIMARY, isActive } from "./nav";
import { NoticesBell, NoticesProvider } from "./Notices";

const ICONS: Record<string, ReactNode> = {
  Home: <path d="M4 11.5 12 4l8 7.5M6.5 10v9.5h11V10" />,
  Orders: <path d="M5 7.5 12 4l7 3.5v9L12 20l-7-3.5v-9ZM5 7.5l7 3.5 7-3.5M12 11v9" />,
  Stock: <path d="M4 19.5h16M6.5 19.5v-6M12 19.5V5M17.5 19.5v-9" />,
  Products: <path d="M12 3.5 14 10l6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2 2-6.5Z" />,
  More: <path d="M5 7h14M5 12h14M5 17h14" />,
};

function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

type Auth = { state: "checking" } | { state: "ok"; user: AdminUser } | { state: "error"; message: string };

/**
 * Guards every admin page: asks the API who is signed in, keeps the CSRF token
 * for saves, and sends anyone without a session to the sign-in page.
 * Phones get a bottom tab bar; wide screens get a sidebar.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === "/admin/login";
  const isPrint = /^\/admin\/orders\/[^/]+\/print$/.test(pathname);
  const [auth, setAuth] = useState<Auth>({ state: "checking" });
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (isLogin) return;
    let alive = true;
    call<{ user: AdminUser; csrfToken: string }>("/admin/auth/me")
      .then((r) => {
        if (!alive) return;
        rememberCsrf(r.csrfToken);
        setAuth({ state: "ok", user: r.user });
      })
      .catch((e: unknown) => {
        if (!alive) return;
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
          const here = window.location.pathname + window.location.search;
          router.replace(`/admin/login?next=${encodeURIComponent(here)}`);
          return;
        }
        setAuth({ state: "error", message: errorMessage(e) });
      });
    return () => {
      alive = false;
    };
    // Checked once per visit (and again on "Try again"), not on every page change.
  }, [isLogin, attempt, router]);

  async function signOut() {
    setSigningOut(true);
    try {
      await call("/admin/auth/logout", { method: "POST" });
    } catch {
      /* the cookie may already be gone */
    }
    rememberCsrf("");
    window.location.href = "/admin/login";
  }

  if (isLogin) return <ToastProvider>{children}</ToastProvider>;

  if (auth.state !== "ok") {
    return (
      <div className="grid min-h-dvh place-items-center bg-chaandi p-6">
        {auth.state === "checking" ? (
          <p role="status" className="flex items-center gap-3 text-ink-muted">
            <Spinner /> Opening the admin…
          </p>
        ) : (
          <div className="w-full max-w-sm">
            <Notice tone="error" title="We couldn't open the admin">
              <p>{auth.message}</p>
            </Notice>
            <Button className="mt-4" full onClick={() => { setAuth({ state: "checking" }); setAttempt((a) => a + 1); }}>
              Try again
            </Button>
          </div>
        )}
      </div>
    );
  }

  const user = auth.user;

  if (isPrint) {
    return (
      <AdminContext.Provider value={user}>
        <ToastProvider>{children}</ToastProvider>
      </AdminContext.Provider>
    );
  }

  const moreActive = pathname === "/admin/more" || GROUPS.some((g) => g.items.some((i) => isActive(pathname, i.href)));

  return (
    <AdminContext.Provider value={user}>
      <ToastProvider>
        <NoticesProvider>
        <div className="min-h-dvh bg-chaandi text-ink lg:pl-64">
          <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-3 focus:font-semibold">
            Skip to content
          </a>

          {/* Sidebar: wide screens */}
          <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-white lg:flex">
            <Link href="/admin" className="flex h-16 shrink-0 items-center gap-2 border-b border-line px-5 text-raat" aria-label="Das Sitare admin home">
              <Wordmark height={18} />
              <span className="rounded-full bg-chaandi px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Admin</span>
            </Link>
            <div className="absolute right-3 top-2.5">
              <NoticesBell />
            </div>
            <nav aria-label="Admin" className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
              <ul className="space-y-0.5">
                {PRIMARY.map((i) => (
                  <li key={i.href}>
                    <SideLink href={i.href} active={isActive(pathname, i.href)}>
                      <Icon name={i.label} />
                      {i.label}
                    </SideLink>
                  </li>
                ))}
              </ul>
              {GROUPS.map((g) => (
                <div key={g.title} className="mt-5">
                  <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{g.title}</p>
                  <ul className="space-y-0.5">
                    {g.items.map((i) => (
                      <li key={i.href}>
                        <SideLink href={i.href} active={isActive(pathname, i.href)}>
                          {i.label}
                        </SideLink>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
            <div className="shrink-0 border-t border-line p-3">
              <p className="truncate px-2 text-sm font-semibold">{user.name}</p>
              <p className="truncate px-2 text-xs text-ink-muted">{user.role === "owner" ? "Owner" : "Staff"}</p>
              <div className="mt-2 flex gap-2">
                <a href="/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 flex-1 items-center justify-center rounded-md border border-line px-2 text-sm font-semibold hover:border-raat">
                  View shop
                </a>
                <Button variant="ghost" size="md" className="flex-1 px-2 text-sm" loading={signingOut} onClick={() => void signOut()}>
                  Sign out
                </Button>
              </div>
            </div>
          </aside>

          {/* Top bar: phones */}
          <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-white px-4 lg:hidden">
            <Link href="/admin" className="flex min-h-11 items-center gap-2 text-raat" aria-label="Das Sitare admin home">
              <Star size={18} className="text-sona" />
              <Wordmark height={15} />
            </Link>
            <div className="flex items-center gap-1">
              <NoticesBell />
              <Button variant="ghost" size="sm" className="min-h-11" loading={signingOut} onClick={() => void signOut()}>
                Sign out
              </Button>
            </div>
          </header>

          <main id="admin-main" className="mx-auto w-full max-w-6xl px-4 pb-28 pt-5 lg:px-8 lg:pb-12 lg:pt-8">
            {children}
          </main>

          {/* Bottom tabs: phones */}
          <nav aria-label="Admin" className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
            <ul className="mx-auto grid max-w-xl grid-cols-5">
              {[...PRIMARY, { href: "/admin/more", label: "More" }].map((i) => {
                const active = i.label === "More" ? moreActive : isActive(pathname, i.href);
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      aria-current={active ? "page" : undefined}
                      className={cx("flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold", active ? "text-raat" : "text-ink-muted")}
                    >
                      <span className={cx("grid h-7 w-12 place-items-center rounded-full", active && "bg-chaandi")}>
                        <Icon name={i.label} />
                      </span>
                      {i.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
        </NoticesProvider>
      </ToastProvider>
    </AdminContext.Provider>
  );
}

function SideLink({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cx("flex min-h-11 items-center gap-3 rounded-md px-3 text-[15px] font-semibold", active ? "bg-chaandi text-raat" : "text-ink-muted hover:bg-chaandi/60 hover:text-raat")}
    >
      {children}
    </Link>
  );
}
