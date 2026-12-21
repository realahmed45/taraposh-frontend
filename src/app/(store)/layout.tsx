import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/Logo";
import { EmptyState } from "@/components/store/Constellation";
import { Footer } from "@/components/store/Footer";
import { Header } from "@/components/store/Header";
import { Pixel } from "@/components/store/Pixel";
import { StoreProviders } from "@/components/store/Providers";
import { apiGet } from "@/lib/api";
import { safePath } from "@/lib/format";
import type { Site } from "@/lib/types";

export default async function StoreLayout({ children }: { children: ReactNode }) {
  const { data: site } = await apiGet<Site>("/site", { revalidate: 60, tags: ["site"] });

  if (site?.maintenanceMode) {
    return (
      <main className="on-night grid min-h-dvh place-items-center bg-raat text-white">
        <div>
          <div className="flex justify-center">
            <Wordmark height={26} className="text-white" />
          </div>
          <EmptyState night title="Back very soon">
            {site.maintenanceMessage || "We're polishing a few things."}
          </EmptyState>
        </div>
      </main>
    );
  }

  const a = site?.announcement;
  return (
    <StoreProviders>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[90] focus:rounded-md focus:bg-white focus:px-4 focus:py-3 focus:shadow-lg">
        Skip to content
      </a>
      {a?.text && (
        <div className="on-night bg-raat px-4 py-2 text-center text-[13px] text-white no-print">
          {a.href ? (
            <Link href={safePath(a.href)} className="underline-offset-4 hover:underline">
              {a.text}
            </Link>
          ) : (
            a.text
          )}
        </div>
      )}
      <Header menu={site?.menu ?? []} moreLinks={site?.footerMenu ?? []} />
      <main id="main" className="min-h-[60dvh]">
        {children}
      </main>
      <Footer site={site} />
      <Pixel pixelId={process.env.NEXT_PUBLIC_META_PIXEL_ID || site?.metaPixelId || ""} />
    </StoreProviders>
  );
}
