export interface NavItem {
  href: string;
  label: string;
  hint?: string;
  ownerOnly?: boolean;
}

export const PRIMARY: NavItem[] = [
  { href: "/admin", label: "Home" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/stock", label: "Stock" },
  { href: "/admin/products", label: "Products" },
];

export const GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Catalogue",
    items: [
      { href: "/admin/categories", label: "Categories", hint: "Add, nest, reorder and hide" },
      { href: "/admin/options", label: "Options", hint: "Occasions, colours, platings, sizes" },
      { href: "/admin/collections", label: "Collections", hint: "By hand or by rule" },
      { href: "/admin/looks", label: "Looks", hint: "Photos with points of light" },
    ],
  },
  {
    title: "Shop front",
    items: [
      { href: "/admin/banner", label: "Banner", hint: "The moving picture on the home page" },
      { href: "/admin/content", label: "Content", hint: "Home page, menus, policies, FAQ" },
      { href: "/admin/coupons", label: "Coupons", hint: "Discount codes" },
      { href: "/admin/reviews", label: "Reviews", hint: "Approve what customers wrote" },
    ],
  },
  {
    title: "People and numbers",
    items: [
      { href: "/admin/custom", label: "Custom requests", hint: "Quote, make and track custom orders" },
      { href: "/admin/orders/call-list", label: "Call these", hint: "Orders waiting for a phone call" },
      { href: "/admin/customers", label: "Customers", hint: "History, notes, block list" },
      { href: "/admin/reports", label: "Reports", hint: "Sales, profit, best sellers" },
    ],
  },
  {
    title: "Setup",
    items: [
      { href: "/admin/settings", label: "Settings", hint: "Delivery, payments, messages, team" },
      { href: "/admin/system", label: "System health", hint: "Failed jobs, messages, backups" },
    ],
  },
];

/** The most specific nav entry that matches the current path. */
export function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin";
  if (href === "/admin/orders") return pathname === href || (pathname.startsWith("/admin/orders/") && !pathname.startsWith("/admin/orders/call-list"));
  return pathname === href || pathname.startsWith(`${href}/`);
}
