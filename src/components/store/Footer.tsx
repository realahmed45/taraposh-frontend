import Link from "next/link";
import { Wordmark } from "@/components/Logo";
import { formatPkMobile, normalizePkMobile, safePath, waLink } from "@/lib/format";
import type { Site } from "@/lib/types";

export function Footer({ site }: { site: Site | null }) {
  const b = site?.business;
  const wa = b?.whatsapp && normalizePkMobile(b.whatsapp);
  const links = site?.footerMenu?.length ? site.footerMenu : [{ label: "FAQ", href: "/faq" }];
  const year = new Date().getFullYear();
  return (
    <footer className="on-night mt-20 bg-raat text-white no-print">
      <div className="container-page grid gap-10 py-14 md:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <div>
          <Wordmark height={24} className="text-white" />
          <p className="mt-4 max-w-xs text-sm text-white/70">Ten stars. Yours to wear.</p>
        </div>
        <nav aria-label="Shop">
          <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-white/60">Shop</h2>
          <ul className="mt-3 space-y-0.5">
            <li>
              <Link href="/shop" className="inline-flex min-h-11 items-center text-[15px] hover:text-sona">
                Shop all
              </Link>
            </li>
            <li>
              <Link href="/design-your-own" className="inline-flex min-h-11 items-center text-[15px] hover:text-sona">
                Design your own
              </Link>
            </li>
            {(site?.menu ?? []).map((m) => (
              <li key={m.href}>
                <Link href={safePath(m.href)} className="inline-flex min-h-11 items-center text-[15px] hover:text-sona">
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Help">
          <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-white/60">Help</h2>
          <ul className="mt-3 space-y-0.5">
            <li>
              <Link href="/track" className="inline-flex min-h-11 items-center text-[15px] hover:text-sona">
                Track my order
              </Link>
            </li>
            {links.map((m) => (
              <li key={m.href}>
                <Link href={safePath(m.href)} className="inline-flex min-h-11 items-center text-[15px] hover:text-sona">
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-white/60">Talk to us</h2>
          <ul className="mt-3 space-y-0.5 text-[15px]">
            {wa && (
              <li>
                <a href={waLink(wa, "Assalam o alaikum, I have a question.")} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center hover:text-sona">
                  WhatsApp {formatPkMobile(wa)}
                </a>
              </li>
            )}
            {b?.email && (
              <li>
                <a href={`mailto:${b.email}`} className="inline-flex min-h-11 items-center break-all hover:text-sona">
                  {b.email}
                </a>
              </li>
            )}
            {b?.instagram && /^https:\/\//.test(b.instagram) && (
              <li>
                <a href={b.instagram} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center hover:text-sona">
                  Instagram
                </a>
              </li>
            )}
            {b?.facebook && /^https:\/\//.test(b.facebook) && (
              <li>
                <a href={b.facebook} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center hover:text-sona">
                  Facebook
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-5 text-sm text-white/60 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {b?.legalName || b?.name || "Das Sitare"}. Delivered across Pakistan.
          </p>
          <ul className="flex gap-5">
            <li>
              <Link href="/p/privacy" className="inline-flex min-h-11 items-center hover:text-white">
                Privacy
              </Link>
            </li>
            <li>
              <Link href="/p/terms" className="inline-flex min-h-11 items-center hover:text-white">
                Terms
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
