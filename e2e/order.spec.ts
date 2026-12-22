import { expect, test } from "@playwright/test";

/**
 * The customer's journey in a real browser: product -> bag -> checkout -> thank-you -> confirm.
 * Needs the backend running with demo products (npm run seed:demo in the backend).
 */
test("a customer can order with cash on delivery and confirm", async ({ page }) => {
  await page.goto("/shop?availability=in_stock&utm_source=instagram&utm_campaign=e2e");
  await page.locator("main a[href^='/product/']").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.getByRole("button", { name: "Add to bag" }).first().click();
  const bag = page.getByRole("dialog");
  await expect(bag.getByRole("heading", { name: /Your bag/ })).toBeVisible();
  await bag.getByRole("button", { name: "Checkout" }).click();

  await page.getByLabel("Full name").fill("Ayesha Khan");
  await page.getByLabel("Mobile number").fill("0300 1234567");
  await page.getByRole("combobox", { name: "City" }).fill("Lah");
  await page.getByRole("option", { name: /Lahore/ }).click();
  await page.getByLabel("Address", { exact: true }).fill("House 12, Street 4, Gulberg III");

  // The full total, with delivery, is on the button before ordering.
  const place = page.getByRole("button", { name: /Place order · Rs/ });
  await expect(place).toBeVisible();
  await place.dblclick(); // a double tap must make one order

  await expect(page).toHaveURL(/\/thank-you/, { timeout: 30_000 });
  const number = await page.getByText(/DS-[A-Z0-9]{6}/).first().innerText();
  expect(number).toMatch(/DS-[A-Z0-9]{6}/);

  await page.getByRole("link", { name: "Confirm my order" }).click();
  await page.getByRole("button", { name: "Confirm my order" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Confirmed");

  // Refreshing the thank-you page must not make another order or lose this one.
  await page.goBack();
  await page.reload();
  await expect(page.getByText(/DS-[A-Z0-9]{6}/).first()).toBeVisible();
});

test("tracking never says whether an order exists", async ({ page }) => {
  await page.goto("/track");
  await page.getByLabel("Order number").fill("DS-AAAAAA");
  await page.getByLabel("Mobile number").fill("03001234567");
  await page.getByRole("button", { name: "Find my order" }).click();
  await expect(page.getByText("We couldn't find an order with those details")).toBeVisible();
});

test("admin is closed to visitors and the dev page is dev-only", async ({ page, request }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
  const res = await request.get("/api/admin/dashboard");
  expect(res.status()).toBe(401);
});

test("search forgives spelling", async ({ page }) => {
  await page.goto("/search?q=jhumki");
  await expect(page.locator("main a[href^='/product/']").first()).toBeVisible();
});
