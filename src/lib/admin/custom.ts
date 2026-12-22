import type { CustomStatus } from "@/lib/custom";
import type { OrderStatus, PaymentStatus, Tone } from "./labels";
import type { OrderMessage } from "./types";

export const CUSTOM_STATUS_LABEL: Record<CustomStatus, string> = {
  new: "To quote",
  quoted: "Quoted",
  accepted: "Waiting for payment",
  paid: "Paid, to make",
  making: "Making",
  ready: "Ready to pack",
  dispatched: "Dispatched",
  declined: "Declined",
  expired: "Quote expired",
};

export const CUSTOM_STATUS_TONE: Record<CustomStatus, Tone> = {
  new: "warning",
  quoted: "neutral",
  accepted: "neutral",
  paid: "night",
  making: "night",
  ready: "success",
  dispatched: "success",
  declined: "error",
  expired: "error",
};

/** GET /admin/custom-requests */
export interface CustomRow {
  id: string;
  number: string;
  status: CustomStatus;
  createdAt: string;
  customer: { name: string; phone: string; city: string };
  summary: string;
  description: string;
  imagesCount: number;
  neededBy: string;
  price: number | null;
  expiresAt: string | null;
  dueAt: string | null;
  orderId: string | null;
}

export interface CustomList {
  requests: CustomRow[];
  total: number;
  page: number;
  pages: number;
  counts: Partial<Record<CustomStatus, number>>;
}

export interface CustomSettings {
  enabled: boolean;
  minMakingDays: number;
  quoteExpiryDays: number;
  standardSizes: string[];
}

/** GET /admin/custom-requests/:id */
export interface CustomDetail {
  request: {
    id: string;
    number: string;
    status: CustomStatus;
    createdAt: string;
    design: { shape: { name: string }; length: { name: string }; finish: { name: string }; description: string; colours: string[]; vibe: string };
    imagesCount: number;
    hasSketch: boolean;
    size: { kind: "standard" | "measurements"; standard: string; measurements: number[] };
    neededBy: string;
    customer: { name: string; phone: string; email: string; city: string; address: string };
    quote: { price: number | null; deliveryFee: number; deposit: number | null; makingDays: number | null; expiresAt: string | null; note: string; sentAt: string | null; round: number };
    declineReason: string;
    dueAt: string | null;
    times?: Record<string, string>;
  };
  statusLabel: string;
  can: { quote: boolean; decline: boolean; startMaking: boolean; ready: boolean };
  defaults: { quoteExpiryDays: number };
  declineReasons: string[];
  order: { id: string; number: string; orderStatus: OrderStatus; paymentStatus: PaymentStatus; total: number; advanceAmount: number; codAmount: number; paymentSubmitted: boolean } | null;
  messages: OrderMessage[];
  links: { tel: string; whatsapp: string; phoneDisplay: string };
}

/** Whole days from now until a moment (negative = late), counted in Pakistan days. */
export function daysUntil(iso: string, now = Date.now()) {
  const day = (t: number) => Math.floor((t + 5 * 3600_000) / 86400_000);
  return day(new Date(iso).getTime()) - day(now);
}

export function dueText(iso: string | null) {
  if (!iso) return "";
  const n = daysUntil(iso);
  if (n < 0) return `${-n} day${n === -1 ? "" : "s"} late`;
  if (n === 0) return "Due today";
  if (n === 1) return "Due tomorrow";
  return `Due in ${n} days`;
}
