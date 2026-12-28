import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { correctTo, openMore, rally, startMatch, won } from "./helpers";

async function expectAccessible(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  const found = violations.map(({ id, nodes }) => `${where}: ${id} at ${nodes[0]!.target}`);
  expect(found).toEqual([]);
}
const expectNoSidewaysScroll = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);

test("every screen passes the automated checks", async ({ page }) => {
  await page.goto("/");
  await expectAccessible(page, "home");
  await page.goto("/#/new");
  await page.getByText("Match rules:").click();
  await expectAccessible(page, "setup");
  await startMatch(page);
  await expectAccessible(page, "live");
  await openMore(page);
  await expectAccessible(page, "more");
  await page.getByRole("button", { name: "Correct the score" }).click();
  await expectAccessible(page, "correct");
  await page.getByRole("button", { name: "Close" }).click();
  await openMore(page, "Team 1 (2 left)");
  await expectAccessible(page, "time-out");
  await page.getByRole("button", { name: "Resume play" }).click();
  await correctTo(page, 10, 0);
  await expect(page.getByText("Time to change ends")).toBeVisible();
  await expectAccessible(page, "change ends");
  await won(page, "a").click();
  await expect(page.getByRole("heading", { name: "Team 1 won the match" })).toBeVisible();
  await expectAccessible(page, "match over");
  await page.getByRole("link", { name: "Match details" }).click();
  await page.getByText("Everything recorded").click();
  await expectAccessible(page, "match");
  await page.goto("/#/history");
  await expect(page.getByText("Won by Team 1", { exact: true })).toBeVisible();
  await expectAccessible(page, "history");
  await page.goto("/#/settings");
  await expectAccessible(page, "settings");
});

test("the info page passes the automated checks and leads to the app", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "How it works" }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole("heading", { name: "How to get it" })).toBeVisible();
  await expectAccessible(page, "about");
  const { height } = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height });
  await expectNoSidewaysScroll(page);
  await page.getByRole("link", { name: "Open the app" }).first().click();
  await expect(page.getByRole("link", { name: "New match" })).toBeVisible();
});

test("live buttons are at least 64 pixels, and fit a small phone", async ({ page }) => {
  const landscape = page.viewportSize()!.width > page.viewportSize()!.height;
  await page.setViewportSize(landscape ? { width: 640, height: 300 } : { width: 360, height: 560 });
  await startMatch(page);
  await correctTo(page, 21 - 11, 10);
  const main = page.getByRole("main");
  for (const button of await main.getByRole("button").all()) {
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(64);
    expect(box.height).toBeGreaterThanOrEqual(64);
  }
  await expectNoSidewaysScroll(page);
  // Nothing needed during play is off the screen. The end-change prompt is answered first.
  await page.getByRole("button", { name: "Not changing" }).click();
  await expect(page.getByText("Time to change ends")).toBeHidden();
  const tips = page.getByRole("button", { name: "OK" });
  while (await tips.count()) await tips.first().click();
  await expect(won(page, "a")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Undo" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "More" })).toBeInViewport({ ratio: 1 });
});

test("score digits fill a quarter of the height in landscape", async ({ page }) => {
  const { width, height } = page.viewportSize()!;
  test.skip(width < height, "the requirement is for landscape");
  await startMatch(page);
  const digits = await page.getByTestId("score-a").evaluate(async (element) => {
    await document.fonts.ready;
    const style = getComputedStyle(element);
    const context = document.createElement("canvas").getContext("2d")!;
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const { actualBoundingBoxAscent, actualBoundingBoxDescent } = context.measureText("0");
    return actualBoundingBoxAscent + actualBoundingBoxDescent;
  });
  expect(digits / height).toBeGreaterThanOrEqual(0.25);
});

test("a match can be scored with the keyboard alone", async ({ page }) => {
  await startMatch(page);
  await won(page, "a").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("call")).toHaveText("1–0–2");
  await expect(won(page, "a")).toBeFocused();
  await openMore(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("button", { name: "More" })).toBeFocused();
});

test("each change is given to screen readers in words", async ({ page }) => {
  await startMatch(page);
  await rally(page, "a");
  await expect(page.getByRole("status").first()).toHaveText(
    "Point, Team 1. 1–0–2. Player 1 serves from the left.",
  );
});

test("the voice calls the score in order, and can be turned off", async ({ page }) => {
  await page.addInitScript(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    const voice = { lang: "en-US", localService: true, default: true, name: "Test" };
    class Utterance {
      voice = null;
      lang = "";
      volume = 1;
      constructor(public text: string) {}
    }
    const synth = Object.assign(new EventTarget(), {
      getVoices: () => [voice],
      speak: (utterance: Utterance) => utterance.text.trim() && said.push(utterance.text),
      cancel: () => {},
      resume: () => {},
    });
    Object.defineProperty(window, "speechSynthesis", { value: synth });
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: Utterance });
  });
  const said = () => page.evaluate(() => (window as unknown as { said: string[] }).said);
  await startMatch(page);
  await rally(page, "a");
  await expect.poll(said).toEqual(["one, zero, two"]);
  await openMore(page, "Spoken score: on");
  await page.getByRole("button", { name: "Close" }).click();
  await rally(page, "a");
  await page.waitForTimeout(2000);
  expect(await said()).toEqual(["one, zero, two"]);
});
