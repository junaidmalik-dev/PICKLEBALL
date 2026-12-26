import { readFile } from "node:fs/promises";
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
    // Playwright's WebKit has no video encoder to rely on, so the pieces are plain text.
    class FakeRecorder extends EventTarget {
      static isTypeSupported = (type: string) => type === "video/mp4";
      state = "inactive";
      mimeType = "video/mp4";
      timer = 0;
      start(interval: number) {
        this.state = "recording";
        this.timer = window.setInterval(() => this.piece(), interval);
      }
      piece() {
        // Not a BlobEvent, which WebKit lacks when its own recorder is switched off.
        const data = new Blob(["piece"]);
        this.dispatchEvent(Object.assign(new Event("dataavailable"), { data }));
      }
      stop() {
        clearInterval(this.timer);
        this.state = "inactive";
        this.piece();
        this.dispatchEvent(new Event("stop"));
      }
    }
    Object.defineProperty(window, "MediaRecorder", { value: FakeRecorder });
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

async function checkAccessible(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations.map(({ id, nodes }) => `${where}: ${id} at ${nodes[0]!.target}`)).toEqual([]);
}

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

test("records while scoring, and the video can be saved and deleted", async ({ page, browserName }) => {
  await startMatch(page);
  await turnOn(page);
  await page.getByRole("button", { name: "Record" }).click();
  await expect(page.getByTestId("video-info")).toContainText(/Recording 0:0[1-9]/);
  await rally(page, "a");
  await openMore(page, "Team 1 (2 left)");
  await expect(page.getByText("The camera is on and recording.")).toBeVisible();
  await page.getByRole("button", { name: "Resume play" }).click();
  await expect(page.getByTestId("video-info")).toContainText(/Recording 0:0[2-9]/);
  await page.getByRole("button", { name: "Stop recording" }).click();
  await expect(page.getByText("Video saved.")).toBeVisible();
  await expect(page.getByTestId("video-info")).toContainText("not recording");

  // Leaving during a second recording still keeps it.
  await page.getByRole("button", { name: "Record" }).click();
  await expect(page.getByTestId("video-info")).toContainText(/Recording 0:0[1-9]/);
  await page.evaluate(() => (location.hash = location.hash.replace("live", "match")));
  await expect(page.getByRole("heading", { name: "Videos" })).toBeVisible();
  await page.reload();
  const saveButtons = page.getByRole("button", { name: /^Save video/ });
  await expect(saveButtons).toHaveCount(2);
  await checkAccessible(page, "videos");

  // An iPhone would open its share menu, which a test cannot see into.
  await page.evaluate(() => Object.defineProperty(navigator, "canShare", { value: () => false }));
  const download = page.waitForEvent("download");
  await saveButtons.first().click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^pickleball-video-.*\.(mp4|webm)$/);
  const bytes = await readFile(await file.path());
  if (browserName === "chromium") {
    // MP4 has "ftyp" at byte 4. WebM starts with the EBML mark.
    const mp4 = bytes.subarray(4, 8).toString() === "ftyp";
    expect(mp4 || bytes.readUInt32BE(0) === 0x1a45dfa3).toBe(true);
    expect(bytes.length).toBeGreaterThan(10_000);
  } else {
    expect(bytes.toString()).toMatch(/^(piece){2,}$/);
  }

  await page.getByRole("button", { name: /^Delete video/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete video" }).click();
  await expect(saveButtons).toHaveCount(1);
});

test("sound is recorded only when it is chosen", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "needs the browser's own test microphone");
  const audioTracks = () =>
    video(page).evaluate(
      (element: HTMLVideoElement) => (element.srcObject as MediaStream).getAudioTracks().length,
    );
  await startMatch(page);
  await turnOn(page);
  expect(await audioTracks()).toBe(0);
  await page.getByRole("button", { name: "Stop video" }).click();
  await page.getByRole("button", { name: "Video", exact: true }).click();
  await page.getByRole("radio", { name: "On" }).check();
  await page.getByRole("button", { name: "Turn on camera" }).click();
  await expect(page.getByTestId("video-info")).toContainText("Camera and microphone on");
  expect(await audioTracks()).toBe(1);
  await page.getByRole("button", { name: "Record" }).click();
  await expect(page.getByTestId("video-info")).toContainText(/Recording with sound 0:0[1-9]/);
  await page.getByRole("button", { name: "Stop recording" }).click();
  await expect(page.getByText("Video saved.")).toBeVisible();
});

test("scoring carries on when a video cannot be saved", async ({ page }) => {
  await startMatch(page);
  await turnOn(page);
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === "recordingPieces") throw new DOMException("full", "QuotaExceededError");
      return add.apply(this, args);
    };
  });
  await page.getByRole("button", { name: "Record" }).click();
  await expect(page.getByText("Recording stopped.")).toBeVisible();
  await rally(page, "a");
  await expect(page.getByTestId("call")).toHaveText("1–0–2");
  await expect.poll(() => isPlaying(page)).toBe(true);
});

test("the smoother picture falls back when the browser refuses it", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "needs a camera that reports its frame rate");
  await startMatch(page);
  await page.getByRole("button", { name: "Video", exact: true }).click();
  await page.getByRole("radio", { name: "Smoother" }).check();
  await page.getByRole("button", { name: "Turn on camera" }).click();
  await expect(page.getByText("did not allow 60 fps")).toBeVisible();
  await expect(page.getByTestId("video-info")).toContainText("1920×1080");
});

test("a refused camera is explained, and scoring carries on", async ({ page }) => {
  await page.addInitScript(() => {
    const getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError"));
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia } });
  });
  await startMatch(page);
  await turnOn(page);
  await expect(page.getByText("The camera or microphone is blocked.")).toBeVisible();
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

  await page.getByRole("button", { name: "Video", exact: true }).click();
  await checkAccessible(page, "before video");
  await page.getByRole("button", { name: "Turn on camera" }).click();
  await expect.poll(() => isPlaying(page)).toBe(true);
  await checkAccessible(page, "video");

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
