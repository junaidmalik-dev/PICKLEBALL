import { defineConfig, devices } from "@playwright/test";

const iPhone = devices["iPhone 15"];
const pixel = devices["Pixel 7"];

// A moving test picture instead of a camera, with permission already given.
const fakeCamera = {
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
};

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
    // The tests put a stand-in in place of Google, so any client ID will do.
    env: { VITE_GOOGLE_CLIENT_ID: "test.apps.googleusercontent.com" },
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "chromium-portrait", use: { ...pixel, launchOptions: fakeCamera } },
    {
      name: "chromium-landscape",
      use: { ...devices["Pixel 7 landscape"], launchOptions: fakeCamera },
    },
    // Playwright's WebKit is not iPhone Safari, but it shares the engine.
    { name: "webkit-portrait", use: { ...iPhone } },
    { name: "webkit-landscape", use: { ...devices["iPhone 15 landscape"] } },
  ],
});
