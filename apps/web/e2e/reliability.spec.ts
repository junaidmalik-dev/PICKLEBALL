import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { expectLive, rally, startMatch, won } from "./helpers";
import { serveBuild } from "./server";

test("a reload or a new start returns to the exact score", async ({ page }) => {
  await startMatch(page);
  await rally(page, "a");
  await rally(page, "b");
  await page.reload();
  await expectLive(page, "0–1–1", "Player 3 serves from the right");
  await page.goto("/");
  await page.getByRole("link", { name: /Resume/ }).click();
  await expectLive(page, "0–1–1", "Player 3 serves from the right");
  await page.getByRole("button", { name: "Undo" }).click();
  await expectLive(page, "1–0–2", "Player 1 serves from the left");
});

test("opens and scores with no internet after the first visit", async ({ page }) => {
  // Stops a real server, because reloading under Playwright's offline switch ends in an
  // internal WebKit error instead of a page.
  const site = await serveBuild();
  await page.goto(site.url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The first page is not controlled by the worker until it is loaded again.
  await page.reload();
  await site.stop();
  await expect(fetch(site.url)).rejects.toThrow();

  await page.reload();
  await startMatch(page, site.url);
  await rally(page, "a");
  await page.reload();
  await expect(page.getByTestId("call")).toHaveText("1–0–2");
  await page.goto(`${site.url}about`);
  await expect(page.getByRole("heading", { name: "How to get it" })).toBeVisible();
});

test("contacts no other site, and shows no errors", async ({ page, baseURL }) => {
  const elsewhere: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => {
    if (!/^(blob|data):/.test(request.url()) && !request.url().startsWith(baseURL!)) {
      elsewhere.push(request.url());
    }
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await startMatch(page);
  for (let i = 0; i < 10; i++) await rally(page, "a");
  await won(page, "a").click();
  await page.getByRole("link", { name: "Match details" }).click();
  await expect(page.getByText("Won by Team 1", { exact: true })).toBeVisible();
  await page.goto("/#/settings");
  await expect(page.getByText("(1 saved)")).toBeVisible();
  expect(elsewhere).toEqual([]);
  expect(errors).toEqual([]);
});

test("a second tab cannot record the same rally twice", async ({ page, context }) => {
  await startMatch(page);
  const second = await context.newPage();
  await second.goto(page.url());
  // It must have read the match before the first tab changes it.
  await expect(second.getByTestId("call")).toHaveText("0–0–2");
  await rally(page, "a");
  await won(second, "b").click();
  await expect(second.getByText("changed in another tab")).toBeVisible();
  await expect(second.getByTestId("call")).toHaveText("1–0–2");
});

test("save, delete and import bring a match back", async ({ page }) => {
  await startMatch(page);
  await rally(page, "a");
  await page.goto("/#/settings");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save a copy of all matches" }).click();
  const path = await (await download).path();

  await page.getByText("Save as a spreadsheet (CSV)").click();
  const table = page.waitForEvent("download");
  await page.getByRole("button", { name: "rallies" }).click();
  expect(await readFile(await (await table).path(), "utf8")).toContain("g1-r1,Player 1,Team 1,1-0,false");

  await page.getByRole("button", { name: "Delete everything" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByText("(0 saved)")).toBeVisible();

  await page.getByLabel("Import a saved copy").setInputFiles(path);
  await expect(page.getByText("Matches: 1 added.")).toBeVisible();
  await page.goto("/");
  await page.getByRole("link", { name: /Resume/ }).click();
  await expect(page.getByTestId("call")).toHaveText("1–0–2");
});

test("one match can be deleted", async ({ page }) => {
  await startMatch(page);
  await page.goto(page.url().replace("/live/", "/match/"));
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete match" }).click();
  await expect(page.getByText("No matches yet")).toBeVisible();
});

test("says so, and keeps the old score, when the phone cannot save", async ({ page }) => {
  await startMatch(page);
  await page.evaluate(() => {
    IDBObjectStore.prototype.add = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await won(page, "a").click();
  await expect(page.getByRole("alert").filter({ hasText: "Not saved" })).toBeVisible();
  await expect(page.getByTestId("call")).toHaveText("0–0–2");
});
