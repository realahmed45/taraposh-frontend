import tokens from "@/styles/brand-tokens.json";

/** Lets the admin be installed on a phone as its own app, opening at /admin. */
export function GET() {
  return new Response(
    JSON.stringify({
      name: "Das Sitare admin",
      short_name: "Das Sitare",
      description: "Orders, stock and products for Das Sitare.",
      id: "/admin",
      start_url: "/admin",
      scope: "/admin",
      display: "standalone",
      orientation: "portrait",
      background_color: tokens.color.chaandi,
      theme_color: tokens.color.raat,
      icons: [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
      shortcuts: [
        { name: "Orders", url: "/admin/orders" },
        { name: "Stock", url: "/admin/stock" },
        { name: "Call these", url: "/admin/orders/call-list" },
      ],
    }),
    { headers: { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "public, max-age=3600" } },
  );
}
