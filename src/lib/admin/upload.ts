"use client";

import { csrf } from "./session";
import type { Img } from "./types";

export type UploadFolder = "products" | "categories" | "looks" | "options";

interface UploadResult {
  ok: boolean;
  name: string;
  image?: Img;
  error?: string;
}

function xhrPost<T>(path: string, form: FormData, onProgress?: (fraction: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", `/api${path}`);
    x.setRequestHeader("accept", "application/json");
    const t = csrf();
    if (t) x.setRequestHeader("x-csrf-token", t);
    x.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
    };
    x.onerror = () => reject(new Error("We couldn't reach the shop. Check your connection and try again."));
    x.onload = () => {
      let json: unknown = null;
      try {
        json = JSON.parse(x.responseText);
      } catch {
        /* not JSON */
      }
      if (x.status >= 200 && x.status < 300) return resolve(json as T);
      const msg = (json as { error?: { message?: string } } | null)?.error?.message;
      reject(new Error(msg ?? (x.status === 413 ? "That photo is too large. Try one under 10 MB." : "The upload didn't work. Please try again.")));
    };
    x.send(form);
  });
}

/**
 * Upload one image with progress. Product photos are checked, re-encoded and
 * centre-cropped to 4:5 by the server.
 */
export async function uploadImage(file: File, folder: UploadFolder, onProgress?: (fraction: number) => void): Promise<Img> {
  const form = new FormData();
  form.append("folder", folder);
  form.append("files", file, file.name);
  const r = await xhrPost<{ results: UploadResult[] }>("/admin/catalog/uploads/images", form, onProgress);
  const first = r.results[0];
  if (!first?.ok || !first.image) throw new Error(first?.error ?? "The upload didn't work. Please try again.");
  return first.image;
}

export const MAX_VIDEO_BYTES = 30 * 1024 * 1024;

/** Upload one product video (MP4 or WebM, up to 30 MB) with progress. The server checks the real file type. */
export async function uploadVideo(file: File, onProgress?: (fraction: number) => void): Promise<Img> {
  const form = new FormData();
  form.append("file", file, file.name);
  const r = await xhrPost<{ video: Img }>("/admin/catalog/uploads/video", form, onProgress);
  if (!r?.video) throw new Error("The upload didn't work. Please try again.");
  return r.video;
}

/** Re-crop to 4:5 from a crop box given as fractions of the picture. */
export async function cropImage(file: Blob, box: { x: number; y: number; width: number; height: number }): Promise<Img> {
  const form = new FormData();
  form.append("x", String(box.x));
  form.append("y", String(box.y));
  form.append("width", String(box.width));
  form.append("height", String(box.height));
  form.append("file", file, "crop.jpg");
  const r = await xhrPost<{ image: Img }>("/admin/catalog/uploads/images/crop", form);
  return r.image;
}
