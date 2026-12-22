export interface Img {
  url: string;
  alt?: string;
  width?: number;
  height?: number;
}

export interface ProductCard {
  id: string;
  slug: string;
  title: string;
  priceMin: number;
  priceMax: number;
  inStock: boolean;
  image: Img | null;
  image2?: Img | null;
  isDemo?: boolean;
  plating?: string;
  compareAtPrice?: number | null;
}

export interface LookPoint {
  x: number;
  y: number;
  product: ProductCard;
  variantId: string;
  price: number;
  available: boolean;
}

export interface Look {
  id: string;
  slug: string;
  name: string;
  image: Img | null;
  isDemo?: boolean;
  points: LookPoint[];
}

export interface Variant {
  id: string;
  sku: string;
  label: string;
  options: { axis: string; axisName: string; slug: string; name: string }[];
  price: number;
  compareAtPrice: number | null;
  available: boolean;
  lowStock: number | null;
}

export interface Product {
  id: string;
  slug: string;
  title: string;
  description: string;
  department: string;
  categories: { name: string; slug: string }[];
  attributes: { key: string; name: string; values: { slug: string; name: string }[] }[];
  material: string;
  plating: string;
  stones: string;
  weight: string;
  size: string;
  boxContents: string;
  care: string;
  sizeGuide: string;
  images: (Img & { id: string; variantIds: string[] })[];
  video: { url: string; poster?: string } | null;
  variants: Variant[];
  priceMin: number;
  priceMax: number;
  inStock: boolean;
  /** Made after ordering: never sold out because of stock. */
  madeToOrder?: boolean;
  makingDays?: number | null;
  /** Making slots left today. null = no daily limit. */
  slotsLeftToday?: number | null;
  /** The "custom" size option asks for the customer's measurements. */
  acceptsMeasurements?: boolean;
  isDemo: boolean;
  related: ProductCard[];
  looks: Look[];
  reviews: { id: string; name: string; city?: string; rating: number; body: string; createdAt?: string }[];
  rating: { average: number; count: number } | null;
  seoTitle: string;
  seoDescription: string;
  updatedAt: string;
}

export interface Facet {
  key: string;
  name: string;
  options: { slug: string; name: string; swatch: string; count: number }[];
}

export interface Listing {
  category: { name: string; slug: string; description?: string; image?: Img | null; seoTitle?: string; seoDescription?: string } | null;
  collection: { name: string; slug: string; description?: string } | null;
  products: ProductCard[];
  total: number;
  page: number;
  perPage: number;
  pages: number;
  facets: Facet[];
  priceRange: { min: number; max: number };
}

export interface Site {
  business: { name: string; legalName: string; email: string; phone: string; whatsapp: string; address: string; instagram: string; facebook: string; returnAddress: string };
  announcement: { text: string; href?: string; active: boolean } | null;
  menu: { label: string; href: string; _id?: string }[];
  footerMenu: { label: string; href: string; _id?: string }[];
  categories: { id: string; name: string; slug: string; parentId: string | null; image: Img | null; department: string }[];
  delivery: { defaultFee: number; freeDeliveryThreshold: number; defaultEtaMinDays: number; defaultEtaMaxDays: number };
  payments: { codEnabled: boolean; codMaxOrder: number; advanceDiscountPercent: number; methods: string[] };
  exchangeWindowDays: number;
  metaPixelId: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface City {
  id: string;
  name: string;
  province: string;
  deliveryFee: number;
  etaMinDays: number;
  etaMaxDays: number;
  codAvailable: boolean;
}

export interface QuoteLine {
  /** The line's identity in the bag: variant, plus measurements when there are any. */
  key: string;
  productId: string;
  variantId: string;
  sku: string;
  title: string;
  variantLabel: string;
  slug: string;
  image: string;
  unitPrice: number;
  qty: number;
  lineTotal: number;
  available: number;
  lookId: string | null;
  measurements?: number[] | null;
  madeToOrder?: boolean;
  makingDays?: number | null;
  problem: string | null;
}

export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  discount: number;
  advanceDiscount: number;
  deliveryFee: number;
  freeDelivery?: boolean;
  freeDeliveryThreshold: number;
  amountToFreeDelivery: number;
  total: number;
  coupon: { code: string; description?: string } | null;
  couponError: string | null;
  city?: { id: string; name: string; etaMinDays: number; etaMaxDays: number; codAvailable: boolean } | null;
  advanceDiscountPercent?: number;
  hasProblems: boolean;
}

export interface PublicOrder {
  number: string;
  orderStatus: string;
  statusLabel: string;
  paymentStatus: string;
  paymentMethod: string;
  createdAt: string;
  statusTimes: Record<string, string>;
  courier: { name?: string; trackingNumber?: string; trackingUrl?: string } | null;
  items: { id: string; title: string; variantLabel: string; qty: number; image: string; slug: string; lineTotal: number; variantId: string; madeToOrder?: boolean; makingDays?: number | null; measurements?: number[] }[];
  subtotal: number;
  discount: number;
  advanceDiscount: number;
  deliveryFee: number;
  total: number;
  codAmount: number;
  /** Custom orders (made from an accepted quote): the set is made first, and a deposit may be paid in advance. */
  isCustom?: boolean;
  customReady?: boolean;
  /** What is paid in advance. Equal to the total unless a custom order has a deposit. */
  payNow?: number;
  customer: { name: string; phone: string; city: string; cityId?: string; address: string; landmark?: string; email?: string };
  payment?: { submittedAt?: string; rejectReason?: string; transactionId?: string };
  exchangeRequests?: { reason: string; status: string; createdAt: string }[];
}
