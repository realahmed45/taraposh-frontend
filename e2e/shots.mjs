// Design-review screenshots:  node e2e/shots.mjs [only-width]
// Needs the store and backend running with demo products.
import { chromium } from "@playwright/test";

const base = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const widths = process.argv[2] ? [Number(process.argv[2])] : [360, 768, 1440];
const list = await (await fetch(base + "/api/products?availability=in_stock&perPage=6")).json();
const [p1, p2] = list.products.map((p) => p.slug);
const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? "msedge" });

for (const w of widths) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 500 ? 740 : 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const shot = async (name, full = true) => {
    await page.waitForTimeout(700);
    await page.screenshot({ path: `shots/${name}-${w}.png`, fullPage: full });
    console.log("shot", name, w);
  };
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await shot("home");
  await page.goto(base + "/shop", { waitUntil: "networkidle" });
  await shot("listing");
  await page.goto(base + `/product/${p1}`, { waitUntil: "networkidle" });
  await shot("product");
  await page.getByRole("button", { name: "Add to bag" }).first().click();
  await page.waitForTimeout(1200);
  await shot("bag-drawer", false);
  await page.goto(base + `/product/${p2}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Add to bag" }).first().click();
  await page.waitForTimeout(1200);
  await page.goto(base + "/bag", { waitUntil: "networkidle" });
  await shot("bag");
  await page.goto(base + "/checkout", { waitUntil: "networkidle" });
  await shot("checkout");
  await page.goto(base + "/track", { waitUntil: "networkidle" });
  await shot("tracking");
  await ctx.close();
}
await browser.close();
