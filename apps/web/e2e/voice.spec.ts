import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { rally, startMatch } from "./helpers";
import { serveBuild } from "./server";

/**
 * A made-up voice says: "one, zero, two", then something else, then "zero, one, one",
 * then "two, one, one" twice, as if the call before it had been missed.
 */
const CALLS = fileURLToPath(new URL("calls.wav", import.meta.url));

/** Replaces the microphone with the recording. The model, worker and screen are real. */
async function speakInto(page: Page) {
  await page.route("**/calls.wav", async (route) =>
    route.fulfill({ body: await readFile(CALLS), contentType: "audio/wav" }),
  );
  await page.addInitScript(() => {
    const getUserMedia = async () => {
      const context = new AudioContext();
      const file = await fetch("/calls.wav");
      const source = context.createBufferSource();
      source.buffer = await context.decodeAudioData(await file.arrayBuffer());
      const microphone = context.createMediaStreamDestination();
      source.connect(microphone);
      // The recording starts once the page is listening.
      const timer = setInterval(() => {
        if (!document.body.textContent?.includes("Listening")) return;
        clearInterval(timer);
        source.start();
      }, 50);
      Object.assign(window, { track: microphone.stream.getAudioTracks()[0] });
      return microphone.stream;
    };
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
  });
}
async function listen(page: Page) {
  await page.getByRole("button", { name: "Listen", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Turn on microphone" }).click();
}
const status = (page: Page) => page.getByTestId("voice");
const call = (page: Page) => page.getByTestId("call");

test("keeps score from spoken calls, with no taps and no other site", async ({ page }) => {
  test.setTimeout(90_000);
  const elsewhere: string[] = [];
  page.on("request", (request) => {
    if (!/^(blob:|data:|http:\/\/localhost:)/.test(request.url())) elsewhere.push(request.url());
  });
  await speakInto(page);
  await startMatch(page);
  await listen(page);
  await expect(status(page)).toHaveText("Listening", { timeout: 30_000 });
  const loudness = page.getByTestId("loudness");
  await expect.poll(() => loudness.evaluate((bar) => bar.clientWidth), { timeout: 20_000 }).toBeGreaterThan(0);
  await expect(call(page)).toHaveText("1–0–2", { timeout: 20_000 });
  await expect(status(page)).toContainText("Heard 1–0–2");
  await expect(call(page)).toHaveText("0–1–1", { timeout: 20_000 });
  await expect(status(page)).toContainText("Heard 2–1–1? Call it again", { timeout: 20_000 });
  await expect(call(page)).toHaveText("0–1–1");
  await expect(call(page)).toHaveText("2–1–1", { timeout: 20_000 });
  expect(elsewhere).toEqual([]);

  // A call can be undone like a tap.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(call(page)).toHaveText("0–1–1");
  await page.getByRole("button", { name: "Stop listening" }).click();
  const track = () =>
    page.evaluate(() => (window as unknown as { track: MediaStreamTrack }).track.readyState);
  expect(await track()).toBe("ended");
});

test("explains a blocked microphone and keeps scoring", async ({ page }) => {
  await page.addInitScript(() => {
    const getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError"));
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
  });
  await startMatch(page);
  await listen(page);
  await expect(page.getByText("The microphone is blocked.")).toBeVisible();
  await rally(page, "a");
  await expect(call(page)).toHaveText("1–0–2");
});

test("says so when the model cannot be fetched", async ({ page }) => {
  // A server without the files, because WebKit does not let a test block a worker's requests.
  const site = await serveBuild({ without: ".onnx" });
  await speakInto(page);
  await startMatch(page, site.url);
  await listen(page);
  await expect(page.getByText("Listening could not start.")).toBeVisible({ timeout: 20_000 });
  await rally(page, "a");
  await site.stop();
});

test("has no accessibility problems", async ({ page }) => {
  await startMatch(page);
  await page.getByRole("button", { name: "Listen", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});
