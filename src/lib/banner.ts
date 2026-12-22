import type { Img, ProductCard } from "./types";

/** A point of light on one nail, in % of the 4:5 banner canvas. */
export interface BannerDot {
  x: number;
  y: number;
}

/** One featured set: its hand picture, its dots, and the product they open. */
export interface BannerSlide {
  hand: Img | null;
  dots: BannerDot[];
  product: ProductCard | null;
  variantId: string | null;
  price: number;
  available: boolean;
}

/** GET /banner. Layers that are null are drawn as labelled placeholders. */
export interface Banner {
  sky: Img | null;
  woman: Img | null;
  intervalSeconds: number;
  slides: BannerSlide[];
}

export const MAX_BANNER_SETS = 4;
export const MAX_BANNER_DOTS = 10;

/**
 * The placeholder hands, on a 400 x 500 canvas: each finger runs from its base
 * to its tip. The drawing and its ten dots both come from this one list.
 */
export const PLACEHOLDER_FINGERS: { bx: number; by: number; tx: number; ty: number; w: number }[] = [
  // the hand nearer her face
  { bx: 228, by: 398, tx: 204, ty: 364, w: 15 },
  { bx: 236, by: 374, tx: 227, ty: 318, w: 13 },
  { bx: 250, by: 370, tx: 250, ty: 306, w: 13 },
  { bx: 264, by: 374, tx: 273, ty: 314, w: 13 },
  { bx: 276, by: 384, tx: 293, ty: 338, w: 12 },
  // the second hand, lower and to the right
  { bx: 313, by: 430, tx: 296, ty: 394, w: 15 },
  { bx: 322, by: 406, tx: 317, ty: 352, w: 13 },
  { bx: 336, by: 402, tx: 340, ty: 341, w: 13 },
  { bx: 350, by: 406, tx: 361, ty: 349, w: 13 },
  { bx: 362, by: 416, tx: 379, ty: 373, w: 12 },
];

const round1 = (n: number) => Math.round(n * 10) / 10;

/** The middle of each placeholder nail, as dots. */
export const PLACEHOLDER_DOTS: BannerDot[] = PLACEHOLDER_FINGERS.map((f) => ({
  x: round1(((f.tx + (f.bx - f.tx) * 0.1) / 400) * 100),
  y: round1(((f.ty + (f.by - f.ty) * 0.1) / 500) * 100),
}));

export const EMPTY_BANNER: Banner = { sky: null, woman: null, intervalSeconds: 6, slides: [] };
