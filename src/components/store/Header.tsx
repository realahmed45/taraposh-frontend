"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Wordmark } from "@/components/Logo";
import { Dialog } from "@/components/ui/Dialog";
import { cx, safePath } from "@/lib/format";
import { useBag } from "./Bag";
import { SearchBox } from "./SearchBox";

interface MenuItem {
  label: string;
  href: string;
}

const iconBtn = "relative grid size-11 place-items-center rounded-full hover:bg-raat/5 active:bg-raat/10";

export function Header({ menu, moreLinks }: { menu: MenuItem[]; moreLinks: MenuItem[] }) {
  const { count, setOpen, ready } = useBag();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  const items = [{ label: "Shop all", href: "/shop" }, ...menu.map((m) => ({ label: m.label, href: safePath(m.href) }))];

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-chaandi/95 backdrop-blur-sm no-print">
      <div className="container-page flex h-14 items-center gap-1 lg:h-16">
        <button type="button" className={cx(iconBtn, "-ml-2 lg:hidden")} onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen}>
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h10" />
          </svg>
        </button>

        <Link href="/" aria-label="Das Sitare home" className="mr-auto flex min-h-11 items-center px-1 lg:mr-10">
          <Wordmark height={22} className="text-raat" />
        </Link>

        <nav aria-label="Main" className="mr-auto hidden lg:block">
          <ul className="flex items-center gap-1">
            {items.map((m) => {
              const active = pathname === m.href;
              return (
                <li key={m.href}>
                  <Link href={m.href} aria-current={active ? "page" : undefined} className={cx("relative inline-flex min-h-11 items-center px-3 text-[15px] font-medium transition-colors hover:text-rani", active && "text-rani")}>
                    {m.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <button type="button" className={iconBtn} onClick={() => setSearchOpen(true)} aria-label="Search">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4 4" />
          </svg>
        </button>
        <button type="button" className={cx(iconBtn, "-mr-2")} onClick={() => setOpen(true)} aria-label={ready && count ? `Open bag, ${count} ${count === 1 ? "piece" : "pieces"}` : "Open bag"} data-bag-target>
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 8h14l-1 12H6L5 8Z" />
            <path d="M9 8V7a3 3 0 0 1 6 0v1" strokeLinecap="round" />
          </svg>
          {ready && count > 0 && (
            <span className="tnum absolute right-0.5 top-0.5 grid min-w-5 place-items-center rounded-full bg-rani px-1 text-[11px] font-semibold leading-5 text-white" aria-hidden="true">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </button>
      </div>

      <Dialog open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu" side="right">
        <nav aria-label="Menu">
          <ul className="divide-y divide-line">
            {items.map((m) => (
              <li key={m.href}>
                <Link href={m.href} className="flex min-h-14 items-center font-display text-2xl">
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>
          <ul className="mt-6 space-y-1">
            {[{ label: "Track my order", href: "/track" }, ...moreLinks].map((m) => (
              <li key={m.href}>
                <Link href={safePath(m.href)} className="flex min-h-11 items-center text-[15px] text-ink-muted">
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Dialog>
      <SearchBox open={searchOpen} onClose={() => setSearchOpen(false)} />
    </header>
  );
}
