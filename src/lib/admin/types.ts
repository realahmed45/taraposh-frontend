import type { OrderStatus, PaymentMethod, PaymentStatus } from "./labels";

/** An uploaded image as the API stores it. */
export interface Img {
  _id?: string;
  key: string;
  url: string;
  width?: number | null;
  height?: number | null;
  alt: string;
  variantIds: string[];
}

/** Strip server-only fields so an image can be sent back in a PUT/POST body. */
export function imgBody(i: Img): Img {
  return { ...(i._id ? { _id: i._id } : {}), key: i.key, url: i.url, width: i.width ?? null, height: i.height ?? null, alt: i.alt ?? "", variantIds: (i.variantIds ?? []).map(String) };
}

export interface City {
  id: string;
  name: string;
  province: string;
  deliveryFee: number;
  etaMinDays: number;
  etaMaxDays: number;
  codAvailable: boolean;
  active: boolean;
  order: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  order: number;
  hidden: boolean;
  description: string;
  department: string;
  image: Img | null;
  productCount: number;
}

export interface AttrOption {
  id: string;
  attribute: string;
  name: string;
  slug: string;
  order: number;
  hidden: boolean;
  swatch: string;
  image: Img | null;
}

export interface Attribute {
  id: string;
  key: string;
  name: string;
  filterable: boolean;
  variantAxis: boolean;
  order: number;
  options: AttrOption[];
}

/** One row of GET /admin/catalog/products */
export interface ProductRow {
  id: string;
  title: string;
  slug: string;
  status: "draft" | "published" | "scheduled" | "archived";
  publishAt: string | null;
  image: string;
  priceMin: number;
  priceMax: number;
  variants: number;
  available: number;
  reserved: number;
  fulfilment?: "in_stock" | "made_to_order";
  isDemo: boolean;
  updatedAt: string;
}

/** One variant inside GET /admin/catalog/products/:id */
export interface AdminVariant {
  _id: string;
  productId: string;
  sku: string;
  options: Record<string, string>;
  label: string;
  price: number;
  compareAtPrice: number | null;
  unitCost: number;
  vendorSku: string;
  onHand: number;
  reserved: number;
  available: number;
  awaitingInspection: number;
  lowStockLevel: number;
  order: number;
}

/** GET /admin/catalog/products/:id */
export interface AdminProduct {
  _id: string;
  title: string;
  slug: string;
  description: string;
  department: string;
  categoryIds: string[];
  attributes: Record<string, string[]>;
  material: string;
  plating: string;
  stones: string;
  weight: string;
  size: string;
  boxContents: string;
  care: string;
  sizeGuide: string;
  images: Img[];
  /** One short video, shown as the last slide of the product gallery. */
  video?: Img | null;
  vendor: string;
  tags: string[];
  status: "draft" | "published" | "scheduled" | "archived";
  publishAt: string | null;
  publishedAt: string | null;
  isDemo: boolean;
  relatedProductIds: string[];
  seoTitle: string;
  seoDescription: string;
  priceMin: number;
  priceMax: number;
  /** in_stock: sold from counted stock. made_to_order: made after the order, stock isn't counted. */
  fulfilment?: "in_stock" | "made_to_order";
  makingDays?: number | null;
  dailyCapacity?: number | null;
  acceptsMeasurements?: boolean;
  variants: AdminVariant[];
}

/** One row of GET /admin/catalog/stock */
export interface StockRow {
  id: string;
  productId: string;
  title: string;
  image: string;
  vendor: string;
  status?: string;
  sku: string;
  label: string;
  onHand: number;
  reserved: number;
  available: number;
  awaitingInspection: number;
  lowStockLevel: number;
  unitCost: number;
  low: boolean;
  /** Made after ordering: no stock is counted, and it can always be added to an order. */
  madeToOrder?: boolean;
}

export interface OrderItem {
  _id: string;
  productId: string;
  variantId: string;
  sku: string;
  title: string;
  variantLabel: string;
  image: string;
  slug: string;
  unitPrice: number;
  unitCost: number;
  qty: number;
  lineTotal: number;
  packed: boolean;
  inspection: "none" | "pending" | "restocked" | "written_off";
  /** Made after ordering: this item never touched stock. */
  madeToOrder?: boolean;
  makingDays?: number | null;
  /** Karachi day (YYYY-MM-DD) the order was taken: making starts from here. */
  makingDay?: string;
  /** Ten widths in mm: left hand thumb to little finger, then right hand. Empty = none. */
  measurements?: number[];
}

export interface OrderCustomer {
  name: string;
  phone: string;
  email: string;
  cityId: string | null;
  city: string;
  address: string;
  landmark: string;
  note: string;
}

/** The order document as the admin API returns it. */
export interface Order {
  _id: string;
  id?: string;
  number: string;
  /** Set when this order was made from an accepted custom quote. */
  customRequestId?: string | null;
  customReady?: boolean;
  /** Custom orders: the part paid in advance (the rest is collected on delivery). */
  advanceAmount?: number | null;
  source: string;
  customerId?: string;
  customer: OrderCustomer;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  advanceDiscount: number;
  deliveryFee: number;
  total: number;
  codAmount: number;
  coupon?: { code: string | null; freeDelivery?: boolean };
  paymentMethod: PaymentMethod;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  payment?: { transactionId: string; screenshotKey: string; submittedAt: string | null; reviewedAt: string | null; rejectReason: string; refundedAmount: number };
  courier?: { name: string; trackingNumber: string; trackingUrl: string };
  statusTimes?: Partial<Record<"confirmedAt" | "packedAt" | "dispatchedAt" | "outForDeliveryAt" | "deliveredAt" | "cancelledAt" | "returningAt" | "returnedAt", string>>;
  cancelReason: string;
  callList?: { added: boolean; addedAt?: string; outcome: string; attempts: number };
  exchangeRequests: { _id: string; reason: string; details: string; status: "requested" | "approved" | "declined" | "completed"; createdAt: string }[];
  notes: { _id: string; text: string; by: string; at: string }[];
  tracking?: { utmSource?: string; utmMedium?: string; utmCampaign?: string; landingPage?: string };
  version: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderEvent {
  _id: string;
  type: string;
  fromStatus?: string;
  toStatus?: string;
  fromPayment?: string;
  toPayment?: string;
  actor: string;
  note: string;
  createdAt: string;
}

export interface OrderMessage {
  id: string;
  audience: "customer" | "owner";
  channel: "email" | "whatsapp";
  template: string;
  to: string;
  subject: string;
  text: string;
  status: string;
  error: string;
  waFallbackUrl: string;
  createdAt: string;
  sentAt?: string;
  isMock: boolean;
}

/** GET /admin/orders/:id */
export interface OrderDetail {
  order: Order;
  statusLabel: string;
  nextStatuses: OrderStatus[];
  courierIsManual: boolean;
  events: OrderEvent[];
  messages: OrderMessage[];
  customer: { id: string; ordersCount: number; deliveredCount: number; returnedCount: number; cancelledCount: number; blocked: boolean; notes: string; measurements?: number[]; measurementsAt?: string | null } | null;
  links: { tel: string; whatsapp: string };
}

/** One row of GET /admin/orders */
export interface OrderRow {
  id: string;
  number: string;
  createdAt: string;
  customer: { name: string; phone: string; city: string };
  itemsCount: number;
  firstImage: string;
  total: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  callList?: { added: boolean; outcome: string; attempts: number };
  source: string;
  isDemo: boolean;
}

export interface MenuItem {
  label: string;
  href: string;
}

export interface HomeSection {
  type: string;
  enabled: boolean;
  title: string;
  subtitle: string;
  config: Record<string, unknown>;
}

export interface PaymentAccount {
  method: "bank" | "easypaisa" | "jazzcash";
  title: string;
  accountName: string;
  accountNumber: string;
  iban: string;
  instructions: string;
  enabled: boolean;
}

/** The single settings document (GET /admin/settings → settings). */
export interface Settings {
  business: { name: string; legalName: string; phone: string; whatsapp: string; email: string; address: string; instagram: string; facebook: string; returnAddress: string };
  delivery: { defaultFee: number; freeDeliveryThreshold: number; defaultEtaMinDays: number; defaultEtaMaxDays: number; courierCostPerParcel: number; returnCostPerParcel: number };
  payments: { codEnabled: boolean; codMaxOrder: number; advanceDiscountPercent: number; accounts: PaymentAccount[] };
  messaging: { reminder1Hours: number; reminder2Hours: number; autoCancelHours: number; quietStartHour: number; quietEndHour: number; reviewRequestDays: number; dailySummaryHour: number; textOverrides: Record<string, string> };
  alerts: { emails: string[]; enabled: Record<string, boolean> };
  exchange: { windowDays: number };
  announcement: { text: string; link: string; active: boolean };
  homeSections: HomeSection[];
  menu: MenuItem[];
  footerMenu: MenuItem[];
  tracking: { metaPixelId: string };
  stock: { defaultLowStockLevel: number };
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface SettingsResponse {
  settings: Settings;
  alertKinds: string[];
  integrations: Record<string, string | boolean>;
}
