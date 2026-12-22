"use client";

import { useEffect, useRef, useState } from "react";
import { Picture } from "@/components/Picture";
import { Dialog } from "@/components/ui/Dialog";
import { cx } from "@/lib/format";
import type { Product } from "@/lib/types";
import { Placeholder } from "./ProductCard";

/** Swipe on phones, thumbnails on larger screens, tap to zoom. */
export function Gallery({ images, video, title, focusImageId }: { images: Product["images"]; video: Product["video"]; title: string; focusImageId?: string | null }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const slides = images.length + (video ? 1 : 0);

  const go = (i: number, smooth = true) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ left: el.clientWidth * i, behavior: smooth ? "smooth" : "auto" });
  };

  useEffect(() => {
    if (!focusImageId) return;
    const i = images.findIndex((im) => im.id === focusImageId);
    if (i > -1) go(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the chosen variant changes
  }, [focusImageId]);

  if (!images.length && !video) {
    return (
      <div className="aspect-[4/5] overflow-hidden rounded-md bg-white">
        <Placeholder label="Photo coming soon" />
      </div>
    );
  }

  return (
    <div className="md:grid md:grid-cols-[72px_1fr] md:gap-3">
      <ul className="hidden max-h-[640px] flex-col gap-2 overflow-y-auto md:flex" aria-label="Photos">
        {images.map((im, i) => (
          <li key={im.id}>
            <button type="button" onClick={() => go(i)} aria-label={`Show photo ${i + 1}`} aria-current={index === i ? "true" : undefined} className={cx("block aspect-[4/5] w-full overflow-hidden rounded-sm border-2 bg-white", index === i ? "border-raat" : "border-transparent hover:border-line")}>
              <Picture src={im.url} alt="" sizes="72px" />
            </button>
          </li>
        ))}
        {video && (
          <li>
            <button type="button" onClick={() => go(images.length)} aria-label="Show video" className={cx("grid aspect-[4/5] w-full place-items-center rounded-sm border-2 bg-raat text-white", index === images.length ? "border-raat" : "border-transparent")}>
              <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true">
                <path d="M8 5v14l11-7z" />
              </svg>
            </button>
          </li>
        )}
      </ul>

      <div className="relative -mx-4 md:mx-0">
        <div
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget;
            setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
          }}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto md:rounded-md"
          tabIndex={0}
          role="region"
          aria-label={`Photos of ${title}`}
        >
          {images.map((im, i) => (
            <button key={im.id} type="button" onClick={() => setZoom(i)} className="block aspect-[4/5] w-full shrink-0 cursor-zoom-in snap-center bg-white" aria-label={`Zoom photo ${i + 1} of ${images.length}`}>
              <Picture src={im.url} alt={im.alt || `${title}, photo ${i + 1}`} width={im.width} height={im.height} priority={i === 0} sizes="(min-width: 1024px) 45vw, 100vw" />
            </button>
          ))}
          {video && (
            <div className="aspect-[4/5] w-full shrink-0 snap-center bg-raat">
              {/* Never plays by itself: nothing loads until the customer taps play. The first photo stands in until then. */}
              <video src={video.url} poster={video.poster ?? images[0]?.url} controls playsInline preload="none" className="size-full object-contain" aria-label={`Video of ${title}`} />
            </div>
          )}
        </div>
        {slides > 1 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5 md:hidden" aria-hidden="true">
            {Array.from({ length: slides }, (_, i) => (
              <span key={i} className={cx("h-1.5 rounded-full transition-all", index === i ? "w-5 bg-raat" : "w-1.5 bg-raat/30")} />
            ))}
          </div>
        )}
      </div>

      <Dialog open={zoom !== null} onClose={() => setZoom(null)} title={title} wide>
        {zoom !== null && images[zoom] && (
          <div className="overflow-auto">
            {/* eslint-disable-next-line @next/next/no-img-element -- full-size original for zooming */}
            <img src={images[zoom].url} alt={images[zoom].alt || title} className="mx-auto max-w-none touch-pinch-zoom md:max-w-full" style={{ width: "min(1200px, 180%)" }} />
          </div>
        )}
      </Dialog>
    </div>
  );
}
