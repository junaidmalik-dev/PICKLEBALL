import { defineConfig, devices } from "@playwright/test";

const iPhone = devices["iPhone 15"];
const pixel = devices["Pixel 7"];

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: "http://localhost:4173", trace: "retain-on-failure" },
  webServer: {
    command: "pnpm build && pnpm preview",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "chromium-portrait", use: { ...pixel } },
    { name: "chromium-landscape", use: { ...devices["Pixel 7 landscape"] } },
    // Playwright's WebKit is not iPhone Safari, but it shares the engine.
    { name: "webkit-portrait", use: { ...iPhone } },
    { name: "webkit-landscape", use: { ...devices["iPhone 15 landscape"] } },
  ],
});
