import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { FakeSheets } from "../../../packages/google/test/fakeSheets";
import { correctTo, startMatch, won } from "./helpers";
import { serveBuild } from "./server";

// Playwright cannot stand in for Google while a service worker is in between.
test.use({ serviceWorkers: "block" });

/** What Google's script does, as far as the app can tell. `outcome` is what the person did there. */
const googleScript = (outcome: string) => `
  window.google = { accounts: { oauth2: {
    initTokenClient: (config) => ({ requestAccessToken: () => {
      const outcome = window.outcome ?? ${JSON.stringify(outcome)};
      if (outcome.startsWith("popup")) return config.error_callback({ type: outcome });
      config.callback(outcome === "unticked"
        ? { access_token: "t", expires_in: 3599, scope: "openid" }
        : { access_token: outcome, expires_in: 3599, scope: "openid " + config.scope });
    } }),
    revoke: (token, done) => done({ successful: true }),
  } } };`;

async function standInForGoogle(context: BrowserContext, outcome = "token") {
  const sheets = new FakeSheets();
  await context.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({ contentType: "text/javascript", body: googleScript(outcome) }),
  );
  await context.route("https://sheets.googleapis.com/**", async (route) => {
    const request = route.request();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    try {
      const answer = await sheets.fetch(request.url(), {
        method: request.method(),
        headers: { Authorization: (await request.headerValue("authorization")) ?? "" },
        body: request.postData(),
      });
      await route.fulfill({
        status: answer.status,
        headers,
        contentType: "application/json",
        body: await answer.text(),
      });
    } catch {
      await route.abort();
    }
  });
  return sheets;
}

async function finishMatch(page: Page) {
  await startMatch(page);
  await correctTo(page, 10, 0);
  await won(page, "a").click();
  await expect(page.getByRole("heading", { name: "Team 1 won the match" })).toBeVisible();
}
async function openSync(page: Page) {
  await page.goto("/#/settings");
  await page.getByRole("link", { name: "Copy to Google Sheets" }).click();
  await expect(page.getByRole("heading", { name: "Google Sheets", level: 1 })).toBeVisible();
}
const copy = (page: Page) => page.getByRole("button", { name: "Copy to Google Sheets" });
async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations.map(({ id, nodes }) => `${id} at ${nodes[0]!.target}`)).toEqual([]);
}

test("a finished match reaches the sheet, and Google can be disconnected", async ({ page, context }) => {
  const sheets = await standInForGoogle(context);
  const errors: string[] = [];
  page.on("console", (entry) => entry.type() === "error" && errors.push(entry.text()));
  await page.goto("/sync");
  await expect(page.getByText("Finish a match first.")).toBeVisible();
  await finishMatch(page);
  await openSync(page);
  await expect(page.getByText("1 match to copy.")).toBeVisible();
  await expectAccessible(page);
  await copy(page).click();
  await expect(page.getByText("Done. 1 match copied.")).toBeVisible();
  await expect(page.getByText("All your finished matches are in your sheet.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open your sheet" })).toHaveAttribute(
    "href",
    "https://docs.google.com/spreadsheets/d/book1/edit",
  );
  expect(sheets.records("Matches")).toMatchObject([{ team_1: "Team 1", winner: "Team 1" }]);
  await expectAccessible(page);

  await page.getByRole("button", { name: "Disconnect Google" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByText("The app can no longer reach your Google account.")).toBeVisible();
  await expect(page.getByText("1 match to copy.")).toBeVisible();
  await page.getByRole("link", { name: "Home" }).click();
  await expect(page.getByRole("link", { name: "New match" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("each way of not signing in is explained, and nothing is lost", async ({ page, context }) => {
  await standInForGoogle(context, "popup_closed");
  await finishMatch(page);
  await openSync(page);
  const outcomes = {
    popup_closed: "closed before you finished",
    popup_failed_to_open: "Allow pop-ups",
    unticked: "did not get your permission",
  };
  for (const [outcome, text] of Object.entries(outcomes)) {
    await page.evaluate((next) => Object.assign(window, { outcome: next }), outcome);
    await copy(page).click();
    await expect(page.getByRole("alert")).toContainText(text);
  }
  await page.evaluate(() => Object.assign(window, { outcome: "token" }));
  await copy(page).click();
  await expect(page.getByText("Done. 1 match copied.")).toBeVisible();
});

test("an expired sign-in asks again, then finishes", async ({ page, context }) => {
  const sheets = await standInForGoogle(context, "old");
  sheets.writeTrouble = [{ status: 401 }];
  await finishMatch(page);
  await openSync(page);
  await copy(page).click();
  await expect(page.getByRole("alert")).toContainText("sign-in ran out");
  await expect(page.getByText("1 match to copy.")).toBeVisible();
  await page.evaluate(() => Object.assign(window, { outcome: "new" }));
  await copy(page).click();
  await expect(page.getByText("Done. 1 match copied.")).toBeVisible();
  expect(sheets.calls.at(-1)!.token).toBe("Bearer new");
  expect(sheets.workbooks.size).toBe(1);
});

test("two tabs copying at once add each row once", async ({ page, context }) => {
  const sheets = await standInForGoogle(context);
  await finishMatch(page);
  await openSync(page);
  const second = await context.newPage();
  await second.goto("/sync");
  await expect(copy(second)).toBeEnabled();
  await expect(copy(page)).toBeEnabled();
  await Promise.all([copy(page).click(), copy(second).click()]);
  for (const tab of [page, second]) await expect(tab.getByText(/^Done\./)).toBeVisible();
  expect(sheets.workbooks.size).toBe(1);
  expect(sheets.records("Matches")).toHaveLength(1);
});

test("an unopenable sheet can be replaced by a new one", async ({ page, context }) => {
  const sheets = await standInForGoogle(context);
  await finishMatch(page);
  await openSync(page);
  await copy(page).click();
  await expect(page.getByText(/^Done\./)).toBeVisible();
  sheets.workbooks.clear();
  await finishMatch(page);
  await openSync(page);
  await copy(page).click();
  await expect(page.getByRole("alert")).toContainText("cannot open your sheet");
  await page.getByRole("button", { name: "Start a new sheet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start a new sheet" }).click();
  await copy(page).click();
  await expect(page.getByText("Done. 2 matches copied.")).toBeVisible();
});

test("without Google, says so and offers to try again", async ({ page, context }) => {
  await context.route("https://accounts.google.com/**", (route) => route.abort());
  await finishMatch(page);
  await openSync(page);
  await expect(page.getByRole("alert")).toContainText("Google could not be reached");
  await expect(copy(page)).toBeHidden();
  await standInForGoogle(context);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(copy(page)).toBeEnabled();
});

test("only the sync page may reach Google", async ({ page }) => {
  const policy = () =>
    page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  await page.goto("/");
  expect(await policy()).not.toContain("google");
  await page.goto("/sync");
  expect(await policy()).toContain("https://accounts.google.com/gsi/client");
});

test.describe("with the offline copy", () => {
  test.use({ serviceWorkers: "allow" });
  test("the page opens without internet, and is not mistaken for the main one", async ({ page }) => {
    const site = await serveBuild();
    await page.goto(site.url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await site.stop();
    await page.goto(`${site.url}sync`);
    await expect(page.getByRole("heading", { name: "Google Sheets", level: 1 })).toBeVisible();
  });
});
