import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { correctTo, openMore, rally, startMatch, won } from "./helpers";

/** Chromium has its own test camera (playwright.config.ts). WebKit gets a drawn one. */
test.beforeEach(async ({ page, browserName }) => {
  if (browserName === "chromium") return;
  await page.addInitScript(() => {
    const getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      Object.assign(canvas, { width: 1280, height: 720 });
      const context = canvas.getContext("2d")!;
      setInterval(() => {
        context.fillStyle = `hsl(${Date.now() % 360} 50% 50%)`;
        context.fillRect(0, 0, 1280, 720);
      }, 40);
      return canvas.captureStream();
    };
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia },
      configurable: true, // A test may replace it.
    });
  });
});

async function turnOn(page: Page) {
  await page.getByRole("button", { name: "Video", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Turn on camera" }).click();
}
const video = (page: Page) => page.locator("video");
const isPlaying = (page: Page) =>
  video(page).evaluate((element: HTMLVideoElement) => element.currentTime > 0 && !element.paused);
/** Keeps the live track where the test can reach it after the video is gone. */
const holdTrack = (page: Page) =>
  video(page).evaluate((element: HTMLVideoElement) => {
    Object.assign(window, { track: (element.srcObject as MediaStream).getVideoTracks()[0] });
  });
const trackState = (page: Page) =>
  page.evaluate(() => (window as unknown as { track: MediaStreamTrack }).track.readyState);

test("shows live video beside a score that still works", async ({ page }) => {
  await startMatch(page);
  await expect(video(page)).toHaveCount(0);
  await turnOn(page);
  await expect.poll(() => isPlaying(page)).toBe(true);
  await expect(page.getByTestId("video-info")).toContainText(/not recording · \d+×\d+/);
  await rally(page, "a");
  await expect(page.getByTestId("call")).toHaveText("1–0–2");
  await expect.poll(() => isPlaying(page)).toBe(true);

  await holdTrack(page);
  await page.getByRole("button", { name: "Stop video" }).click();
  await expect(video(page)).toHaveCount(0);
  expect(await trackState(page)).toBe("ended");
  await expect(page.getByTestId("call")).toHaveText("1–0–2");
});

test("measures the frame rate", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "needs the browser's own test camera");
  await startMatch(page);
  await turnOn(page);
  await expect(page.getByTestId("video-info")).toContainText(/ · [1-9]\d* fps/, { timeout: 10_000 });
});

test("returns after a time-out, and turns off when the match ends or is left", async ({ page }) => {
  await startMatch(page);
  await turnOn(page);
  await openMore(page, "Team 1 (2 left)");
  await expect(page.getByText("The camera is on.")).toBeVisible();
  await page.getByRole("button", { name: "Resume play" }).click();
  await expect.poll(() => isPlaying(page)).toBe(true);
  await holdTrack(page);
  await correctTo(page, 10, 0);
  await won(page, "a").click();
  await expect(page.getByRole("heading", { name: "Team 1 won the match" })).toBeVisible();
  await expect.poll(() => trackState(page)).toBe("ended");

  await page.getByRole("button", { name: "Undo" }).click();
  await turnOn(page);
  await expect.poll(() => isPlaying(page)).toBe(true);
  await holdTrack(page);
  await page.evaluate(() => (location.hash = "#/"));
  await expect(page.getByRole("link", { name: /Resume/ })).toBeVisible();
  await expect.poll(() => trackState(page)).toBe("ended");
});

test("a refused camera is explained, and scoring carries on", async ({ page }) => {
  await page.addInitScript(() => {
    const getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError"));
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia } });
  });
  await startMatch(page);
  await turnOn(page);
  await expect(page.getByText("The camera is blocked.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeInViewport({ ratio: 1 });
  await rally(page, "a");
  await expect(page.getByTestId("call")).toHaveText("1–0–2");
});

test("everything fits a small phone and passes the accessibility checks", async ({ page }) => {
  // Without speech, the tip about it shows at once, not seconds later in the middle of the test.
  await page.addInitScript(() =>
    Object.defineProperty(window, "speechSynthesis", { value: undefined }),
  );
  const landscape = page.viewportSize()!.width > page.viewportSize()!.height;
  await page.setViewportSize(landscape ? { width: 640, height: 300 } : { width: 360, height: 560 });
  await startMatch(page);
  await correctTo(page, 10, 10);
  await page.getByRole("button", { name: "Not changing" }).click();
  await expect(page.getByText("Time to change ends")).toBeHidden();
  const tips = page.getByRole("button", { name: "OK" });
  while (await tips.count()) await tips.first().click();

  const check = async (where: string) => {
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations.map(({ id, nodes }) => `${where}: ${id} at ${nodes[0]!.target}`)).toEqual([]);
  };
  await page.getByRole("button", { name: "Video", exact: true }).click();
  await check("before video");
  await page.getByRole("button", { name: "Turn on camera" }).click();
  await expect.poll(() => isPlaying(page)).toBe(true);
  await check("video");

  for (const button of await page.getByRole("main").getByRole("button").all()) {
    await expect(button).toBeInViewport({ ratio: 1 });
    const box = (await button.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(64);
  }
  for (const team of ["a", "b"]) {
    const [digits, panel] = await Promise.all([
      page.getByTestId(`score-${team}`).evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getBoundingClientRect().width;
      }),
      page.getByTestId(`panel-${team}`).boundingBox(),
    ]);
    expect(digits).toBeLessThanOrEqual(panel!.width);
  }
  expect((await video(page).boundingBox())!.height).toBeGreaterThanOrEqual(120);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
