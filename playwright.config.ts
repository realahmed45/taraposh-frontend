import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against a running store (npm run dev) and backend.
 * Uses the browser already on the machine (Edge or Chrome), so nothing is downloaded.
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  workers: 1,
  reporter: "list",
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000", channel: process.env.E2E_CHANNEL ?? "msedge", trace: "retain-on-failure" },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"], channel: process.env.E2E_CHANNEL ?? "msedge" } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
});
