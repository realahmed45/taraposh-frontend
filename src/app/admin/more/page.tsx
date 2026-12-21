"use client";

import Link from "next/link";
import { PageHeader } from "@/components/admin/ui";
import { GROUPS } from "@/components/admin/nav";
import { useAdmin } from "@/lib/admin/session";

export default function MorePage() {
  const user = useAdmin();
  return (
    <>
      <PageHeader title="More" sub={`Signed in as ${user.name}`} />
      <div className="space-y-6">
        {GROUPS.map((g) => (
          <section key={g.title}>
            <h2 className="mb-2 text-lg">{g.title}</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
              {g.items.map((i) => (
                <li key={i.href}>
                  <Link href={i.href} className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 hover:bg-chaandi/50">
                    <span className="min-w-0">
                      <span className="block font-semibold">{i.label}</span>
                      {i.hint && <span className="block text-sm text-ink-muted">{i.hint}</span>}
                    </span>
                    <svg viewBox="0 0 20 20" className="size-5 shrink-0 text-ink-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m8 5 5 5-5 5" />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <a href="/" target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center rounded-md border border-line bg-white font-semibold hover:border-raat">
          View the shop
        </a>
      </div>
    </>
  );
}
