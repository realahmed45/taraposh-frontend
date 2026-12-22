export type OrderStatus =
  | "pending_confirmation"
  | "confirmed"
  | "packed"
  | "dispatched"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "returning"
  | "returned";

export type PaymentStatus = "cod_due" | "awaiting_verification" | "paid" | "cod_collected" | "refund_due" | "refunded";
export type PaymentMethod = "cod" | "bank" | "easypaisa" | "jazzcash";
export type Tone = "neutral" | "success" | "warning" | "error" | "night";

export const ORDER_STATUSES: OrderStatus[] = ["pending_confirmation", "confirmed", "packed", "dispatched", "out_for_delivery", "delivered", "returning", "returned", "cancelled"];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending_confirmation: "Waiting for confirmation",
  confirmed: "Confirmed",
  packed: "Packed",
  dispatched: "Dispatched",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returning: "Returning",
  returned: "Returned",
};

export const STATUS_TONE: Record<OrderStatus, Tone> = {
  pending_confirmation: "warning",
  confirmed: "night",
  packed: "night",
  dispatched: "neutral",
  out_for_delivery: "neutral",
  delivered: "success",
  cancelled: "error",
  returning: "warning",
  returned: "error",
};

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  cod_due: "Cash on delivery",
  awaiting_verification: "Payment to check",
  paid: "Paid",
  cod_collected: "Cash collected",
  refund_due: "Refund due",
  refunded: "Refunded",
};

export const PAYMENT_TONE: Record<PaymentStatus, Tone> = {
  cod_due: "neutral",
  awaiting_verification: "warning",
  paid: "success",
  cod_collected: "success",
  refund_due: "warning",
  refunded: "neutral",
};

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  cod: "Cash on delivery",
  bank: "Bank transfer",
  easypaisa: "Easypaisa",
  jazzcash: "JazzCash",
};

export const SOURCE_LABEL: Record<string, string> = {
  web: "Website",
  admin: "Added by hand",
  instagram: "Instagram",
  whatsapp: "WhatsApp",
  other: "Other",
};

export const MESSAGE_STATUS_LABEL: Record<string, string> = {
  queued: "Waiting to send",
  sending: "Sending",
  sent: "Sent",
  delivered: "Delivered",
  read: "Read",
  failed: "Failed",
  bounced: "Bounced",
  complained: "Marked as spam",
  skipped: "Skipped",
  manual_pending: "Send by hand",
  manual_done: "Sent by hand",
};

export const MESSAGE_STATUS_TONE: Record<string, Tone> = {
  queued: "neutral",
  sending: "neutral",
  sent: "success",
  delivered: "success",
  read: "success",
  failed: "error",
  bounced: "error",
  complained: "error",
  skipped: "neutral",
  manual_pending: "warning",
  manual_done: "success",
};

export const MOVEMENT_LABEL: Record<string, string> = {
  order_reserved: "Reserved for an order",
  order_released: "Released (order cancelled)",
  order_dispatched: "Dispatched",
  order_edited: "Order edited",
  return_received: "Return received",
  return_restocked: "Return put back on sale",
  return_written_off: "Return written off",
  received_from_vendor: "Received from vendor",
  manual_count: "Stock count",
  damaged: "Damaged",
  initial: "Opening stock",
};

export const ALERT_LABEL: Record<string, string> = {
  new_order: "New order",
  pack_this: "Order ready to pack",
  check_payment: "Payment to check",
  order_cancelled: "Order cancelled",
  return_to_inspect: "Return to inspect",
  exchange_request: "Exchange request",
  low_stock: "Low stock",
  daily_summary: "Daily summary",
  system_problem: "System problem",
  admin_login: "Admin sign-in",
  custom_request: "New custom request",
  quote_accepted: "Custom quote accepted",
  make_this: "Custom set to make (payment approved)",
  custom_due_soon: "Custom set due tomorrow and not ready",
};

export const HOME_SECTION_LABEL: Record<string, string> = {
  hero_look: "The banner (top of the page)",
  categories: "Shop by category",
  new_arrivals: "New arrivals",
  occasions: "Occasions",
  price_collection: "Under a price",
  collection: "A collection",
  brand_story: "Brand story",
  promises: "Our promises",
  reviews: "Customer reviews",
};

/** "order_dispatched" → "Order dispatched" */
export function humanize(s: string | null | undefined) {
  if (!s) return "";
  const t = s.replace(/[_-]+/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
