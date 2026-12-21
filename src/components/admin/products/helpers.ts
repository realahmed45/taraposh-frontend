import { newId } from "@/lib/format";
import type { Tone } from "@/lib/admin/labels";
import type { AdminProduct, AdminVariant, Category } from "@/lib/admin/types";

/** Categories as a flat list for a <select>, children indented under their parent. */
export function categoryOptions(categories: Category[]): { id: string; label: string; depth: number }[] {
  const out: { id: string; label: string; depth: number }[] = [];
  const seen = new Set<string>();
  const walk = (parentId: string | null, depth: number) => {
    for (const c of categories.filter((x) => (x.parentId ? String(x.parentId) : null) === parentId).sort((a, b) => a.order - b.order)) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      out.push({ id: c.id, label: `${"\u00A0\u00A0".repeat(depth)}${depth ? "› " : ""}${c.name}${c.hidden ? " (hidden)" : ""}`, depth });
      walk(c.id, depth + 1);
    }
  };
  walk(null, 0);
  // Anything whose parent is missing still gets listed.
  for (const c of categories) if (!seen.has(c.id)) out.push({ id: c.id, label: c.name, depth: 0 });
  return out;
}

export const PRODUCT_STATUS_TONE: Record<AdminProduct["status"], Tone> = { draft: "neutral", published: "success", scheduled: "warning", archived: "error" };
export const PRODUCT_STATUS_LABEL: Record<AdminProduct["status"], string> = { draft: "Draft", published: "Published", scheduled: "Scheduled", archived: "Archived" };

/** A variant while it is being edited: every box is text until it is saved. */
export interface VariantDraft {
  uid: string;
  _id?: string;
  sku: string;
  label: string;
  options: Record<string, string>;
  price: string;
  compareAtPrice: string;
  unitCost: string;
  vendorSku: string;
  lowStockLevel: string;
  initialStock: string;
  onHand?: number;
  reserved?: number;
  available?: number;
}

export function emptyVariant(): VariantDraft {
  return { uid: newId(8), sku: "", label: "", options: {}, price: "", compareAtPrice: "", unitCost: "", vendorSku: "", lowStockLevel: "", initialStock: "" };
}

export function variantToDraft(v: AdminVariant): VariantDraft {
  return {
    uid: String(v._id),
    _id: String(v._id),
    sku: v.sku,
    label: v.label ?? "",
    options: v.options ?? {},
    price: String(v.price),
    compareAtPrice: v.compareAtPrice != null ? String(v.compareAtPrice) : "",
    unitCost: v.unitCost ? String(v.unitCost) : "",
    vendorSku: v.vendorSku ?? "",
    lowStockLevel: v.lowStockLevel != null ? String(v.lowStockLevel) : "",
    initialStock: "",
    onHand: v.onHand,
    reserved: v.reserved,
    available: v.available,
  };
}
