"use client";

import { call } from "./client";
import { newId } from "./format";

/** Where the visitor came from: saved once and sent with the order. */
export interface Attribution {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  fbclid?: string;
  gclid?: string;
  landingPage?: string;
  at?: number;
}

const KEY = "ds_attr";
const WEEK = 7 * 86400_000;

export function captureAttribution() {
  try {
    const q = new URLSearchParams(location.search);
    const pick = (k: string) => q.get(k)?.slice(0, 190) || undefined;
    const fresh: Attribution = {
      utmSource: pick("utm_source"),
      utmMedium: pick("utm_medium"),
      utmCampaign: pick("utm_campaign"),
      utmContent: pick("utm_content"),
      utmTerm: pick("utm_term"),
      fbclid: q.get("fbclid")?.slice(0, 480) || undefined,
      gclid: q.get("gclid")?.slice(0, 480) || undefined,
    };
    const hasNew = Object.values(fresh).some(Boolean);
    const old = readAttribution();
    // A new ad click replaces the old one; otherwise keep the first landing.
    if (hasNew || !old) {
      localStorage.setItem(KEY, JSON.stringify({ ...fresh, landingPage: (location.pathname + location.search).slice(0, 480), at: Date.now() }));
    }
  } catch {
    /* private mode: orders still work, just without campaign data */
  }
}

export function readAttribution(): Attribution | null {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) ?? "null") as Attribution | null;
    if (!a || !a.at || Date.now() - a.at > WEEK) return null;
    return a;
  } catch {
    return null;
  }
}

function cookie(name: string) {
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : undefined;
}

export function metaIds() {
  const fbp = cookie("_fbp");
  let fbc = cookie("_fbc");
  const a = readAttribution();
  if (!fbc && a?.fbclid) fbc = `fb.1.${a.at ?? Date.now()}.${a.fbclid}`;
  return { fbp, fbc };
}

type Fbq = (...args: unknown[]) => void;
declare global {
  interface Window {
    fbq?: Fbq;
  }
}

type ServerEvent = "ViewContent" | "Search" | "AddToCart" | "InitiateCheckout";

/**
 * One event, two routes: the browser pixel and our server (Conversions API),
 * both carrying the same event id so Meta counts it once.
 */
export function track(eventName: ServerEvent, data: { value?: number; contentIds?: string[]; searchString?: string } = {}) {
  const eventId = newId(20);
  const params: Record<string, unknown> = { currency: "PKR" };
  if (data.value !== undefined) params.value = data.value;
  if (data.contentIds) {
    params.content_ids = data.contentIds;
    params.content_type = "product";
  }
  if (data.searchString) params.search_string = data.searchString;
  try {
    window.fbq?.("track", eventName, params, { eventID: eventId });
  } catch {
    /* blocked pixel: the server copy still goes */
  }
  const { fbp, fbc } = metaIds();
  void call("/events", { body: { eventName, eventId, url: location.href.slice(0, 480), fbp, fbc, ...data } }).catch(() => {});
}

/** Purchase: the server already sent its copy when the order was saved. Refreshing must not send again. */
export function trackPurchaseOnce(eventId: string, value: number, contentIds: string[]) {
  try {
    const k = `ds_purchase_${eventId}`;
    if (localStorage.getItem(k)) return;
    localStorage.setItem(k, "1");
    window.fbq?.("track", "Purchase", { currency: "PKR", value, content_ids: contentIds, content_type: "product" }, { eventID: eventId });
  } catch {
    /* ignore */
  }
}
