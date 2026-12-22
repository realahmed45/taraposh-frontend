// Signs in to admin (first time: sets up two-factor) and screenshots the main screens.
//   node e2e/admin-shots.mjs [width]
import crypto from "node:crypto";
import fs from "node:fs";
import { chromium } from "@playwright/test";

const base = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const email = process.env.E2E_ADMIN_EMAIL ?? "owner@dassitare.test";
const password = process.env.E2E_ADMIN_PASSWORD;
if (!password) throw new Error("Set E2E_ADMIN_PASSWORD to the admin password of your local test owner.");
const secretFile = "e2e/.dev-totp-secret";
const w = Number(process.argv[2] ?? 360);

function totp(secret, t = Date.now()) {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secret.replace(/[\s=]/g, "").toUpperCase()) bits += abc.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(Math.floor(t / 30000)));
  const h = crypto.createHmac("sha1", key).update(msg).digest();
  const o = h[19] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, "0");
}

const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? "msedge" });
const ctx = await browser.newContext({ viewport: { width: w, height: w < 500 ? 740 : 900 }, reducedMotion: "reduce" });
const page = await ctx.newPage();
const problems = [];
page.on("pageerror", (e) => problems.push(`pageerror ${page.url()} ${e.message}`));
page.on("console", (m) => m.type() === "error" && problems.push(`console ${page.url()} ${m.text().slice(0, 200)}`));
page.on("response", (r) => r.status() >= 400 && r.url().includes("/api/") && problems.push(`${r.status()} ${r.request().method()} ${r.url().replace(base, "")}`));

await page.goto(base + "/admin");
await page.waitForURL(/\/admin\/login/);
await page.getByLabel(/email/i).fill(email);
await page.getByLabel(/password/i).fill(password);
await page.getByRole("button", { name: /sign in|continue/i }).first().click();
await page.waitForTimeout(2500);
await page.screenshot({ path: `shots/admin-login-step2-${w}.png`, fullPage: true });

let secret = fs.existsSync(secretFile) ? fs.readFileSync(secretFile, "utf8").trim() : "";
const body = await page.locator("body").innerText();
const found = body.match(/\b[A-Z2-7]{16,64}\b/) ?? body.replace(/\s/g, "").match(/[A-Z2-7]{32}/);
if (found && /set up|scan|authenticator/i.test(body) && !secret) {
  secret = found[0];
  fs.writeFileSync(secretFile, secret);
  console.log("two-factor setup: secret saved");
}
if (!secret) throw new Error("No TOTP secret available. Page says:\n" + body.slice(0, 600));
await page.locator("input").last().fill(totp(secret));
await page.getByRole("button", { name: /turn on|confirm|verify|sign in|continue/i }).first().click();
await page.waitForTimeout(3000);
if (/recovery/i.test(await page.locator("body").innerText())) {
  await page.screenshot({ path: `shots/admin-recovery-${w}.png`, fullPage: true });
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /open the admin/i }).click();
  await page.waitForTimeout(2500);
}
if (/login/.test(page.url())) {
  // Setup finished without signing in: enter a fresh code.
  await page.waitForTimeout(31000);
  await page.locator("input").last().fill(totp(secret));
  await page.getByRole("button", { name: /turn on|confirm|verify|sign in|continue/i }).first().click();
  await page.waitForTimeout(3000);
}
console.log("after sign-in:", page.url());

const orders = await page.evaluate(async () => (await (await fetch("/api/admin/orders")).json()));
const firstOrder = (orders.orders ?? orders.items ?? [])[0];
const prods = await page.evaluate(async () => (await (await fetch("/api/admin/catalog/products")).json()));
const firstProd = (prods.products ?? prods.items ?? [])[0];
const oid = firstOrder?.id ?? firstOrder?._id;
const pid = firstProd?.id ?? firstProd?._id;
const routes = ["/admin", "/admin/orders", oid && `/admin/orders/${oid}`, oid && `/admin/orders/${oid}/print?doc=slip`, "/admin/orders/call-list", "/admin/orders/new", "/admin/products", pid && `/admin/products/${pid}`, "/admin/products/new", "/admin/stock", "/admin/categories", "/admin/options", "/admin/collections", "/admin/looks", "/admin/content", "/admin/coupons", "/admin/reviews", "/admin/customers", "/admin/reports", "/admin/settings", "/admin/system", "/admin/more", "/dev/outbox"].filter(Boolean);
for (const r of routes) {
  await page.goto(base + r, { waitUntil: "networkidle" }).catch((e) => problems.push(`goto ${r} ${e.message.slice(0, 80)}`));
  await page.waitForTimeout(900);
  const name = r.replace(/^\/(admin\/?)?/, "").replace(/[a-f0-9]{24}/, "id").replace(/[/?=]/g, "-") || "home";
  await page.screenshot({ path: `shots/admin-${name}-${w}.png`, fullPage: true });
  const t = await page.locator("body").innerText();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(r.padEnd(46), /something went wrong|couldn.t load|application error/i.test(t) ? "ERROR-TEXT" : "ok", overflow > 2 ? `OVERFLOW ${overflow}px` : "");
}
console.log("\nProblems:\n" + [...new Set(problems)].join("\n"));
await browser.close();
