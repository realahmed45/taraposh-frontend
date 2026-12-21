/** Rs 1,450: whole rupees, always. */
export function rs(n: number | null | undefined) {
  const v = Math.round(Number(n ?? 0));
  return `Rs ${v.toLocaleString("en-US")}`;
}

export function priceRange(min: number, max: number) {
  return min === max ? rs(min) : `From ${rs(min)}`;
}

const PK_OFFSET_MS = 5 * 60 * 60 * 1000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Dates are stored in UTC and always shown in Pakistan time, whatever the device says. */
export function pkDate(d: string | Date | null | undefined, withTime = false) {
  if (!d) return "";
  const t = new Date(new Date(d).getTime() + PK_OFFSET_MS);
  if (Number.isNaN(t.getTime())) return "";
  const date = `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]} ${t.getUTCFullYear()}`;
  if (!withTime) return date;
  const h = t.getUTCHours();
  const m = String(t.getUTCMinutes()).padStart(2, "0");
  return `${date}, ${h % 12 || 12}:${m} ${h < 12 ? "am" : "pm"}`;
}

export function timeAgo(d: string | Date | null | undefined, now = Date.now()) {
  if (!d) return "";
  const s = Math.max(0, Math.round((now - new Date(d).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return pkDate(d);
}

/** Accepts 03XXXXXXXXX, +923XXXXXXXXX, 923XXXXXXXXX. Returns +923XXXXXXXXX or null. */
export function normalizePkMobile(input: string) {
  const d = input.replace(/[^\d+]/g, "").replace(/^\+/, "");
  let m: string | null = null;
  if (/^03\d{9}$/.test(d)) m = d.slice(1);
  else if (/^923\d{9}$/.test(d)) m = d.slice(2);
  else if (/^3\d{9}$/.test(d)) m = d;
  return m ? `+92${m}` : null;
}

export function formatPkMobile(e164: string) {
  const m = /^\+92(3\d{2})(\d{7})$/.exec(e164);
  return m ? `0${m[1]} ${m[2]}` : e164;
}

export function waLink(number: string, text?: string) {
  const digits = (normalizePkMobile(number) ?? number).replace(/\D/g, "");
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function newId(len = 22) {
  const a = new Uint8Array(len);
  crypto.getRandomValues(a);
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from(a, (b) => abc[b % abc.length]).join("");
}

/** Only same-site paths are ever followed, so a link can't send people elsewhere. */
export function safePath(p: string | null | undefined, fallback = "/") {
  if (!p || !p.startsWith("/") || p.startsWith("//") || p.includes("\\")) return fallback;
  return p;
}
