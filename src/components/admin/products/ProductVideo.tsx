"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Field";
import { MAX_VIDEO_BYTES, uploadVideo } from "@/lib/admin/upload";
import type { Img } from "@/lib/admin/types";

/**
 * One short video for a piece: upload with progress, replace, remove.
 * It is shown as the last slide of the product's photos, and never plays by itself.
 */
export function ProductVideo({
  video,
  setVideo,
  poster,
  onRemovedKey,
}: {
  video: Img | null;
  setVideo: (v: Img | null) => void;
  /** The main photo, shown until the video is played. */
  poster?: string;
  /** A video taken off the piece: its file is cleaned up after the next save. */
  onRemovedKey: (key: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const uploading = progress !== null;

  async function choose(file: File | undefined) {
    if (!file || uploading) return;
    setError(null);
    if (!/^video\/(mp4|webm)$/.test(file.type) && !/\.(mp4|webm)$/i.test(file.name)) return setError("Use an MP4 or WebM video. Other kinds don't play on every phone.");
    if (file.size > MAX_VIDEO_BYTES) return setError(`That video is ${(file.size / 1_048_576).toFixed(0)} MB. The limit is 30 MB: trim it or choose a shorter one.`);
    setProgress(0);
    try {
      const next = await uploadVideo(file, setProgress);
      if (video) onRemovedKey(video.key);
      setVideo(next);
      setChanged(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The upload didn't work. Please try again.");
    } finally {
      setProgress(null);
    }
  }

  function remove() {
    if (!video || uploading) return;
    onRemovedKey(video.key);
    setVideo(null);
    setChanged(true);
    setError(null);
  }

  const percent = Math.round((progress ?? 0) * 100);

  return (
    <div className="space-y-3">
      <input
        ref={input}
        type="file"
        accept="video/mp4,video/webm,.mp4,.webm"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          void choose(file);
        }}
      />

      {video ? (
        <div className="max-w-[240px] overflow-hidden rounded-md bg-raat">
          <video key={video.url} src={video.url} poster={poster} controls playsInline preload="metadata" className="aspect-[4/5] w-full object-contain" aria-label="Product video" />
        </div>
      ) : (
        <p className="text-[15px] text-ink-muted">No video yet. A short close-up clip is shown after the photos on the product page. Customers tap to play it.</p>
      )}

      {uploading && (
        <div role="status" aria-live="polite">
          <p className="tnum text-sm text-ink-muted">{percent < 100 ? `Uploading… ${percent}%` : "Almost done: checking the video…"}</p>
          <div className="mt-1 h-2 w-full max-w-sm overflow-hidden rounded-full bg-chaandi" role="progressbar" aria-label="Video upload" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <div className="h-full rounded-full bg-raat transition-[width]" style={{ width: `${percent}%` }} />
          </div>
        </div>
      )}

      {error && <Notice tone="error">{error}</Notice>}

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => input.current?.click()} loading={uploading} loadingText="Uploading…">
          {video ? "Replace video" : "Add a video"}
        </Button>
        {video && (
          <Button variant="ghost" className="text-error" onClick={remove} disabled={uploading}>
            Remove video
          </Button>
        )}
      </div>
      <p className="text-sm text-ink-muted">
        MP4 or WebM, up to 30 MB.{changed && !uploading ? " Save the piece to keep this change." : ""}
      </p>
    </div>
  );
}
