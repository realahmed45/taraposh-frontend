"use client";

import { useRef, useState } from "react";
import type { PointerEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Notice } from "@/components/ui/Field";
import { cropImage } from "@/lib/admin/upload";
import type { Img } from "@/lib/admin/types";

export interface CropTarget {
  image: Img;
  /** What to show: the original file (as an object URL) when we still have it, else the stored photo. */
  src: string;
  /** The original file, if it was uploaded in this session. */
  file: File | null;
}

const FRAME = 4 / 5;

function canvasBlob(img: HTMLImageElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext("2d");
    if (!ctx) return reject(new Error("This browser can't crop photos. Use Replace to upload a new one."));
    try {
      ctx.drawImage(img, 0, 0);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("We couldn't read this photo. Use Replace to upload it again."))), "image/jpeg", 0.95);
    } catch {
      reject(new Error("We couldn't read this photo. Use Replace to upload it again."));
    }
  });
}

/**
 * Crop to 4:5: zoom with the slider, drag the photo to choose what stays in the frame.
 * The server does the real crop from the fractions we send.
 */
export function CropDialog({ target, onClose, onDone }: { target: CropTarget; onClose: () => void; onDone: (img: Img) => void }) {
  const imgRef = useRef<HTMLImageElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [useStored, setUseStored] = useState(false);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0.5, y: 0.5 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);

  const fromFile = !!target.file && !useStored;
  const src = fromFile ? target.src : target.image.url;

  // Size of the photo in "frame widths / frame heights": 1 = exactly fills the frame that way.
  const ratio = natural ? natural.w / natural.h : FRAME;
  const coverW = ratio >= FRAME ? ratio / FRAME : 1;
  const coverH = ratio >= FRAME ? 1 : FRAME / ratio;
  const dw = coverW * zoom;
  const dh = coverH * zoom;
  const left = -(dw - 1) * pan.x;
  const top = -(dh - 1) * pan.y;

  function onDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY };
  }
  function onMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const fw = e.currentTarget.clientWidth || 1;
    const fh = e.currentTarget.clientHeight || 1;
    const dx = (e.clientX - d.x) / fw;
    const dy = (e.clientY - d.y) / fh;
    drag.current = { x: e.clientX, y: e.clientY };
    setPan((p) => ({
      x: dw > 1 ? Math.min(1, Math.max(0, p.x - dx / (dw - 1))) : 0.5,
      y: dh > 1 ? Math.min(1, Math.max(0, p.y - dy / (dh - 1))) : 0.5,
    }));
  }
  function onUp() {
    drag.current = null;
  }

  function nudge(dx: number, dy: number) {
    setPan((p) => ({ x: Math.min(1, Math.max(0, p.x + dx)), y: Math.min(1, Math.max(0, p.y + dy)) }));
  }

  async function save() {
    if (!natural) return;
    setSaving(true);
    setError(null);
    try {
      const el = imgRef.current;
      const blob: Blob = fromFile && target.file ? target.file : el ? await canvasBlob(el) : await Promise.reject(new Error("The photo hasn't loaded yet."));
      const box = {
        x: Math.min(0.95, Math.max(0, -left / dw)),
        y: Math.min(0.95, Math.max(0, -top / dh)),
        width: Math.min(1, 1 / dw),
        height: Math.min(1, 1 / dh),
      };
      const next = await cropImage(blob, box);
      onDone({ ...next, alt: target.image.alt, variantIds: target.image.variantIds });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The crop didn't work. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Crop to 4:5"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Keep as it is
          </Button>
          <Button onClick={() => void save()} loading={saving} loadingText="Cropping…" disabled={!natural || broken}>
            Save crop
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {broken ? (
          <Notice tone="error" title="We couldn't open this photo for cropping">
            Use Replace to upload it again, then crop.
          </Notice>
        ) : (
          <>
            <p className="text-sm text-ink-muted">Drag the photo to choose what stays in the frame. Use the slider to zoom in.</p>
            <div
              role="img"
              aria-label="Crop frame. Drag to move the photo."
              tabIndex={0}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") nudge(-0.05, 0);
                else if (e.key === "ArrowRight") nudge(0.05, 0);
                else if (e.key === "ArrowUp") nudge(0, -0.05);
                else if (e.key === "ArrowDown") nudge(0, 0.05);
                else return;
                e.preventDefault();
              }}
              className="relative mx-auto aspect-[4/5] w-full max-w-[280px] cursor-grab touch-none select-none overflow-hidden rounded-md border border-line bg-chaandi active:cursor-grabbing"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- needs natural size and canvas access */}
              <img
                key={src}
                ref={imgRef}
                src={src}
                alt=""
                crossOrigin={fromFile ? undefined : "anonymous"}
                draggable={false}
                onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                onError={() => {
                  // Some phone formats (HEIC) can't be shown from the file: fall back to the stored photo.
                  if (fromFile) {
                    setNatural(null);
                    setUseStored(true);
                  } else setBroken(true);
                }}
                className="pointer-events-none absolute max-w-none"
                style={{ width: `${dw * 100}%`, height: `${dh * 100}%`, left: `${left * 100}%`, top: `${top * 100}%`, opacity: natural ? 1 : 0 }}
              />
              {!natural && (
                <p role="status" className="absolute inset-0 grid place-items-center text-sm text-ink-muted">
                  Opening photo…
                </p>
              )}
            </div>
            <div>
              <label htmlFor="crop-zoom" className="mb-1.5 block text-sm font-semibold">
                Zoom
              </label>
              <input id="crop-zoom" type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="h-11 w-full accent-raat" />
            </div>
          </>
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Dialog>
  );
}
