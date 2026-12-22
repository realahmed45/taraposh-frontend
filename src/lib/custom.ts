/** Types and small helpers for "Design your own" custom requests. */

export interface CustomChoice {
  slug: string;
  name: string;
  swatch: string;
}

export interface CustomOptions {
  enabled: boolean;
  shapes: CustomChoice[];
  lengths: CustomChoice[];
  finishes: CustomChoice[];
  colours: CustomChoice[];
  vibes: CustomChoice[];
  sizes: string[];
  minMakingDays: number;
  /** YYYY-MM-DD in Pakistan time. */
  earliestDate: string;
  maxImages: number;
  termsPath: string;
}

export type CustomStatus = "new" | "quoted" | "accepted" | "paid" | "making" | "ready" | "dispatched" | "declined" | "expired";

export interface PublicRequest {
  number: string;
  status: CustomStatus;
  createdAt: string;
  design: { shape: string; length: string; finish: string; description: string; colours: string[]; vibe: string };
  imagesCount: number;
  size: { kind: "standard" | "measurements"; standard: string; measurements: number[] };
  neededBy: string;
  customer: { name: string; city: string };
  declineReason: string;
  dueAt: string | null;
  quote: { price: number; deliveryFee: number; total: number; deposit: number; makingDays: number; expiresAt: string; note: string; hasSketch: boolean } | null;
}

export interface RequestView {
  request: PublicRequest;
  canAccept: boolean;
  expired: boolean;
  paymentMethods: ("bank" | "easypaisa" | "jazzcash")[];
  orderToken: string | null;
}

/** "2027-01-14" -> a date at midday Pakistan time, safe to format in any time zone. */
export function dayToDate(day: string) {
  return `${day}T12:00:00+05:00`;
}

export const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

const MAX_SIDE = 1600;

/**
 * Phones take very large photos. Make a reference image smaller before sending,
 * so it uploads quickly on a slow connection. If the browser can't read the file
 * (HEIC on some phones), the original is sent and the server converts it.
 */
export async function shrinkImage(file: File): Promise<Blob> {
  if (file.size < 600 * 1024 || typeof createImageBitmap !== "function") return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}
