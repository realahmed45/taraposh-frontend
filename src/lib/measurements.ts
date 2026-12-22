/**
 * Ten widths in millimetres, one per finger: left hand thumb to little finger,
 * then right hand thumb to little finger. The size option "custom" asks for them.
 * The server checks them again; these helpers only guide the form.
 */
export const CUSTOM_SIZE_SLUG = "custom";
export const MEASURE_MIN = 5;
export const MEASURE_MAX = 25;
export const FINGERS = ["Thumb", "Index", "Middle", "Ring", "Little"] as const;
const SAVED_KEY = "ds_measurements";

export function isMeasurements(m: unknown): m is number[] {
  return Array.isArray(m) && m.length === 10 && m.every((x) => typeof x === "number" && Number.isFinite(x));
}

/** One typed width: a number from 5 to 25 with at most one decimal, or null. */
export function parseWidth(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (!/^\d{1,2}(\.\d)?$/.test(t)) return null;
  const n = Number(t);
  return n >= MEASURE_MIN && n <= MEASURE_MAX ? n : null;
}

/** A bag line is a variant, plus its measurements when it has any (must match the server's key). */
export function lineKey(variantId: string, m?: number[] | null): string {
  return isMeasurements(m) ? `${variantId}:${m.join("-")}` : variantId;
}

export function formatHands(m: number[]): { left: string; right: string } {
  return { left: `${m.slice(0, 5).join(", ")} mm`, right: `${m.slice(5).join(", ")} mm` };
}

export function loadSavedMeasurements(): number[] | null {
  try {
    const m = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "null") as unknown;
    return isMeasurements(m) ? m : null;
  } catch {
    return null;
  }
}

export function saveMeasurements(m: number[] | null) {
  try {
    if (m) localStorage.setItem(SAVED_KEY, JSON.stringify(m));
    else localStorage.removeItem(SAVED_KEY);
  } catch {
    /* storage blocked: the order still carries the measurements */
  }
}
