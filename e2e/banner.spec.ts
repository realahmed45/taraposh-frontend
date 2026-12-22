import { expect, test } from "@playwright/test";

/**
 * Test 25: with reduced motion the home banner is its finished frame at once.
 * Needs the store and the backend running, like the other specs.
 */
test.describe("home banner with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the first frame is in the page the server sends, before any script", async ({ request }) => {
    const res = await request.get("/");
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toContain("bn-stage");
    expect(html).toContain("Shop the sets");
    expect(html).toContain("Design your own");
    expect(html).toContain("Yours to wear.");
  });

  test("the final frame shows immediately and nothing is animating", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const banner = page.locator("section.bn");
    await expect(banner).toBeVisible();
    const first = await banner.boundingBox();

    // Wordmark, line and both buttons are there straight away: no 2.5 second wait.
    await expect(banner.getByRole("img", { name: "Das Sitare" })).toBeVisible({ timeout: 1000 });
    await expect(banner.getByRole("heading", { level: 1, name: /Ten stars\.\s*Yours to wear\./ })).toBeVisible({ timeout: 1000 });
    const shop = banner.getByRole("link", { name: "Shop the sets" });
    const design = banner.getByRole("link", { name: "Design your own" });
    await expect(shop).toBeVisible({ timeout: 1000 });
    await expect(design).toBeVisible({ timeout: 1000 });
    await expect(shop).toHaveAttribute("href", "/shop");
    await expect(design).toHaveAttribute("href", "/design-your-own");

    const frame = await banner.evaluate((el) => {
      const style = (selector: string) => {
        const node = el.querySelector(selector);
        return node ? getComputedStyle(node) : null;
      };
      return {
        // Anything still playing, waiting to play, or looping.
        active: el.getAnimations({ subtree: true }).filter((a) => a.playState !== "finished" && a.playState !== "idle").length,
        letters: style(".bn-letters")?.opacity,
        line: style(".bn-line")?.opacity,
        lineTransform: style(".bn-line")?.transform,
        actions: style(".bn-actions")?.opacity,
        stars: el.querySelectorAll(".bn-star").length,
        starTransform: style(".bn-star")?.transform,
        starOpacity: style(".bn-star")?.opacity,
        womanTransform: style(".bn-rise")?.transform,
        layerTransform: style(".bn-layer")?.transform,
        litDots: Array.from(el.querySelectorAll(".bn-dot")).filter((d) => getComputedStyle(d).opacity === "1").length,
        dots: el.querySelectorAll(".bn-dot").length,
        counter: Array.from(el.querySelectorAll(".bn-count > span")).filter((d) => getComputedStyle(d).opacity !== "0").length,
      };
    });

    expect(frame.active).toBe(0);
    expect(frame.letters).toBe("1");
    expect(frame.line).toBe("1");
    expect(frame.lineTransform).toBe("none");
    expect(frame.actions).toBe("1");
    expect(frame.stars).toBe(10);
    expect(frame.starOpacity).toBe("1");
    expect(frame.starTransform).toBe("none");
    expect(frame.womanTransform).toBe("none");
    expect(frame.layerTransform).toBe("none");
    expect(frame.dots).toBeGreaterThan(0);
    expect(frame.litDots).toBe(frame.dots);
    // The Urdu counter has already "faded": it never shows.
    expect(frame.counter).toBe(0);

    // The banner keeps its box: nothing below it jumps while pictures load.
    await page.waitForLoadState("load");
    const later = await banner.boundingBox();
    expect(later?.height).toBe(first?.height);
  });
});
