"use client";

import { useRef, useState } from "react";
import type { DragEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Notice } from "@/components/ui/Field";
import { Sortable } from "@/components/admin/Sortable";
import { Badge, Check, Confirm } from "@/components/admin/ui";
import { cx, newId } from "@/lib/format";
import { uploadImage } from "@/lib/admin/upload";
import type { Img } from "@/lib/admin/types";
import { CropDialog } from "./CropDialog";
import type { CropTarget } from "./CropDialog";

const MAX_IMAGES = 30;
const PARALLEL = 2;

interface Upload {
  id: string;
  file: File;
  progress: number;
  status: "waiting" | "uploading" | "failed";
  error: string;
  /** When set, the finished photo takes the place of this one instead of being added. */
  replaceKey: string | null;
}

export interface SavedVariant {
  _id: string;
  name: string;
}

/**
 * Product photos: choose many at once, watch each one upload, retry any that fail,
 * drag to reorder (the first is the main photo), crop, describe, assign to variants.
 */
export function ProductImages({
  images,
  setImages,
  variants,
  onRemovedKey,
  hasUnsavedVariants,
}: {
  images: Img[];
  setImages: (fn: (prev: Img[]) => Img[]) => void;
  variants: SavedVariant[];
  /** Photos taken out of the product: their files are cleaned up after the next save. */
  onRemovedKey: (key: string) => void;
  hasUnsavedVariants: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const originals = useRef(new Map<string, File>());
  const queue = useRef<Upload[]>([]);
  const active = useRef(0);
  const replaceFor = useRef<string | null>(null);

  const [uploads, setUploads] = useState<Upload[]>([]);
  const [over, setOver] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [remove, setRemove] = useState<Img | null>(null);
  const [assign, setAssign] = useState<string | null>(null);
  const [crop, setCrop] = useState<CropTarget | null>(null);

  const patch = (id: string, p: Partial<Upload>) => setUploads((list) => list.map((u) => (u.id === id ? { ...u, ...p } : u)));

  async function runOne(u: Upload) {
    active.current++;
    patch(u.id, { status: "uploading", progress: 0, error: "" });
    try {
      const img = await uploadImage(u.file, "products", (f) => patch(u.id, { progress: f }));
      originals.current.set(img.key, u.file);
      if (u.replaceKey) {
        const oldKey = u.replaceKey;
        setImages((prev) => prev.map((i) => (i.key === oldKey ? { ...img, alt: i.alt, variantIds: i.variantIds } : i)));
        // The slot may have been deleted while this was uploading; either way the old file can go.
        onRemovedKey(oldKey);
      } else {
        setImages((prev) => (prev.length >= MAX_IMAGES ? prev : [...prev, img]));
      }
      setUploads((list) => list.filter((x) => x.id !== u.id));
    } catch (e) {
      patch(u.id, { status: "failed", error: e instanceof Error ? e.message : "The upload didn't work." });
    } finally {
      active.current--;
      pump();
    }
  }

  function pump() {
    while (active.current < PARALLEL && queue.current.length) {
      const next = queue.current.shift();
      if (next) void runOne(next);
    }
  }

  function addFiles(list: FileList | File[] | null, replaceKey: string | null = null) {
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    if (!files.length) {
      if (list && Array.from(list).length) setNote("Those files aren't photos. Use JPG, PNG, WebP or HEIC.");
      return;
    }
    setNote(null);
    let chosen = files;
    if (replaceKey) chosen = files.slice(0, 1);
    else {
      const room = MAX_IMAGES - images.length - uploads.filter((u) => !u.replaceKey).length;
      if (room <= 0) {
        setNote(`A piece can have up to ${MAX_IMAGES} photos. Delete one to add another.`);
        return;
      }
      if (files.length > room) {
        chosen = files.slice(0, room);
        setNote(`Only ${room} more photo${room === 1 ? "" : "s"} fit. The rest were left out.`);
      }
    }
    const items: Upload[] = chosen.map((file) => ({ id: newId(8), file, progress: 0, status: "waiting", error: "", replaceKey }));
    setUploads((u) => [...u, ...items]);
    queue.current.push(...items);
    pump();
  }

  function retry(u: Upload) {
    queue.current.push(u);
    patch(u.id, { status: "waiting", error: "", progress: 0 });
    pump();
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setOver(false);
    addFiles(e.dataTransfer.files);
  }

  function openCrop(img: Img) {
    const file = originals.current.get(img.key) ?? null;
    setCrop({ image: img, file, src: file ? URL.createObjectURL(file) : img.url });
  }

  function closeCrop() {
    if (crop?.file) URL.revokeObjectURL(crop.src);
    setCrop(null);
  }

  const assigning = assign ? images.find((i) => i.key === assign) ?? null : null;
  const busyReplace = (key: string) => uploads.some((u) => u.replaceKey === key && u.status !== "failed");

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cx("rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors", over ? "border-raat bg-chaandi" : "border-line bg-white")}
      >
        <input ref={input} id="product-photos" type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <input
          ref={replaceInput}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="Choose the replacement photo"
          tabIndex={-1}
          onChange={(e) => {
            addFiles(e.target.files, replaceFor.current);
            replaceFor.current = null;
            e.target.value = "";
          }}
        />
        <Button variant="secondary" onClick={() => input.current?.click()}>
          Choose photos
        </Button>
        <p className="mt-2 text-sm text-ink-muted">
          <label htmlFor="product-photos">Pick as many as you like, from your phone or computer. On a computer you can also drop them here.</label> Each photo is cropped to 4:5 in the centre. You can adjust the crop afterwards.
        </p>
      </div>

      {note && <Notice tone="warning">{note}</Notice>}

      {uploads.length > 0 && (
        <ul className="space-y-2" aria-label="Uploads">
          {uploads.map((u) => (
            <li key={u.id} className="rounded-md border border-line bg-white p-3">
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 truncate text-sm font-semibold">
                  {u.replaceKey ? "Replacement: " : ""}
                  {u.file.name}
                </p>
                {u.status === "failed" ? (
                  <div className="flex shrink-0 gap-2">
                    <Button variant="secondary" onClick={() => retry(u)}>
                      Retry
                    </Button>
                    <Button variant="ghost" onClick={() => setUploads((l) => l.filter((x) => x.id !== u.id))} aria-label={`Leave out ${u.file.name}`}>
                      Leave out
                    </Button>
                  </div>
                ) : (
                  <span className="tnum shrink-0 text-sm text-ink-muted" role="status">
                    {u.status === "waiting" ? "Waiting" : u.progress >= 1 ? "Finishing…" : `${Math.round(u.progress * 100)}%`}
                  </span>
                )}
              </div>
              {u.status === "failed" ? (
                <p role="alert" className="mt-1 text-sm text-error">
                  {u.error}
                </p>
              ) : (
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-chaandi" role="progressbar" aria-label={`Uploading ${u.file.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(u.progress * 100)}>
                  <div className="h-full rounded-full bg-raat transition-[width]" style={{ width: `${Math.round(u.progress * 100)}%` }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {images.length === 0 && uploads.length === 0 ? (
        <p className="text-sm text-ink-muted">No photos yet. The first photo you add becomes the main photo in the shop.</p>
      ) : (
        <Sortable
          items={images}
          keyOf={(i) => i.key}
          onReorder={(next) => setImages(() => next)}
          label="photo"
          className="grid gap-3 lg:grid-cols-2"
          itemClassName="rounded-lg border border-line bg-white"
          render={(img, index, handle) => (
            <div className="flex gap-3 p-3">
              <div className="w-24 shrink-0">
                <div className="relative aspect-[4/5] overflow-hidden rounded-md bg-chaandi">
                  {/* eslint-disable-next-line @next/next/no-img-element -- straight from storage */}
                  <img src={img.url} alt={img.alt || ""} loading="lazy" className="size-full object-cover" />
                  {busyReplace(img.key) && (
                    <span role="status" className="absolute inset-0 grid place-items-center bg-white/80 text-xs font-semibold">
                      Replacing…
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center justify-between">
                  {handle}
                  <span className="tnum pr-1 text-sm text-ink-muted">{index + 1}</span>
                </div>
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  {index === 0 ? <Badge tone="night">Main photo</Badge> : null}
                  {img.variantIds.length > 0 && <Badge>{img.variantIds.length === 1 ? "1 variant" : `${img.variantIds.length} variants`}</Badge>}
                </div>
                <Input
                  label="Describe the photo"
                  hint="For people who can't see it, and for search."
                  value={img.alt}
                  maxLength={200}
                  onChange={(e) => {
                    const alt = e.target.value;
                    setImages((prev) => prev.map((i) => (i.key === img.key ? { ...i, alt } : i)));
                  }}
                  placeholder="e.g. Gold jhumka with pearl drops"
                />
                <div className="flex flex-wrap gap-x-1 gap-y-0">
                  {index > 0 && (
                    <MiniButton onClick={() => setImages((prev) => [img, ...prev.filter((i) => i.key !== img.key)])}>Make main</MiniButton>
                  )}
                  <MiniButton onClick={() => openCrop(img)}>Crop</MiniButton>
                  <MiniButton
                    onClick={() => {
                      replaceFor.current = img.key;
                      replaceInput.current?.click();
                    }}
                  >
                    Replace
                  </MiniButton>
                  <MiniButton onClick={() => setAssign(img.key)}>Variants</MiniButton>
                  <MiniButton danger onClick={() => setRemove(img)}>
                    Delete
                  </MiniButton>
                </div>
              </div>
            </div>
          )}
        />
      )}

      <Confirm
        open={!!remove}
        onClose={() => setRemove(null)}
        onConfirm={() => {
          if (!remove) return;
          const key = remove.key;
          setImages((prev) => prev.filter((i) => i.key !== key));
          onRemovedKey(key);
          originals.current.delete(key);
          setRemove(null);
        }}
        title="Delete this photo?"
        confirmLabel="Delete photo"
      >
        <p>The photo leaves this piece when you save. This can&apos;t be undone after saving.</p>
      </Confirm>

      <Dialog
        open={!!assigning}
        onClose={() => setAssign(null)}
        title="Show this photo for"
        footer={
          <div className="flex justify-end">
            <Button onClick={() => setAssign(null)}>Done</Button>
          </div>
        }
      >
        {assigning && (
          <div className="space-y-2">
            <p className="text-sm text-ink-muted">Tick the variants this photo belongs to. With nothing ticked, it shows for every variant.</p>
            {variants.length === 0 ? (
              <Notice>This piece has no saved variants yet. Save the piece first, then come back to assign photos.</Notice>
            ) : (
              variants.map((v) => (
                <Check
                  key={v._id}
                  label={v.name}
                  checked={assigning.variantIds.includes(v._id)}
                  onChange={(on) =>
                    setImages((prev) =>
                      prev.map((i) => (i.key === assigning.key ? { ...i, variantIds: on ? [...i.variantIds.filter((x) => x !== v._id), v._id] : i.variantIds.filter((x) => x !== v._id) } : i)),
                    )
                  }
                />
              ))
            )}
            {hasUnsavedVariants && variants.length > 0 && <p className="text-sm text-ink-muted">New variants appear here after you save the piece.</p>}
          </div>
        )}
      </Dialog>

      {crop && (
        <CropDialog
          key={crop.image.key}
          target={crop}
          onClose={closeCrop}
          onDone={(next) => {
            const oldKey = crop.image.key;
            setImages((prev) => prev.map((i) => (i.key === oldKey ? next : i)));
            // Keep the original so the next crop starts from the full photo again.
            if (crop.file) originals.current.set(next.key, crop.file);
            onRemovedKey(oldKey);
            closeCrop();
          }}
        />
      )}
    </div>
  );
}

function MiniButton({ children, onClick, danger }: { children: string; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cx("min-h-11 rounded-md px-2.5 text-sm font-semibold underline-offset-4 hover:underline", danger ? "text-error" : "text-raat")}>
      {children}
    </button>
  );
}
