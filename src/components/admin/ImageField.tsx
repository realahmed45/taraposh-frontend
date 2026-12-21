"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/format";
import { uploadImage } from "@/lib/admin/upload";
import type { UploadFolder } from "@/lib/admin/upload";
import type { Img } from "@/lib/admin/types";

/** One picture: choose, see progress, replace or remove. Used for categories, looks, options and collections. */
export function ImageField({
  label,
  value,
  onChange,
  folder,
  aspect = "aspect-[4/5]",
  hint,
}: {
  label: string;
  value: Img | null;
  onChange: (img: Img | null) => void;
  folder: UploadFolder;
  aspect?: string;
  hint?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setProgress(0);
    try {
      const img = await uploadImage(file, folder, setProgress);
      onChange({ ...img, alt: value?.alt ?? "" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The upload didn't work. Please try again.");
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink">
        {label}
      </label>
      <div className="flex items-start gap-3">
        <div className={cx("relative w-24 shrink-0 overflow-hidden rounded-md border border-line bg-chaandi", aspect)}>
          {value && (
            // eslint-disable-next-line @next/next/no-img-element -- straight from storage
            <img src={value.url} alt={value.alt || ""} className="size-full object-cover" />
          )}
          {progress !== null && (
            <div className="absolute inset-0 grid place-items-center bg-white/80 text-sm font-semibold tnum" role="status">
              {Math.round(progress * 100)}%
            </div>
          )}
        </div>
        <div className="min-w-0 space-y-2">
          <input id={id} ref={input} type="file" accept="image/*" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" loading={progress !== null} loadingText="Uploading…" onClick={() => input.current?.click()}>
              {value ? "Replace photo" : "Choose photo"}
            </Button>
            {value && progress === null && (
              <Button variant="ghost" onClick={() => onChange(null)}>
                Remove
              </Button>
            )}
          </div>
          {error ? (
            <p role="alert" className="text-sm text-error">
              {error}
            </p>
          ) : hint ? (
            <p className="text-sm text-ink-muted">{hint}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
